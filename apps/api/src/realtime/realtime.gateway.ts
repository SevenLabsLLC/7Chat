import { HttpException, Inject, Injectable, OnModuleDestroy } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type {
  MessageView,
  NotificationView,
  PollUpdateEvent,
  ReactionUpdateEvent,
  RealtimePresenceEvent,
  ThreadUpdateEvent,
  VoiceChangedEvent,
} from "@7chat/types";
import { Permission } from "@7chat/permissions";
import { socketCommunitySchema, socketConversationSchema } from "@7chat/validation";
import { Server, type Socket } from "socket.io";
import { AccessService } from "../access/access.service";
import { tokenFromCookieHeader } from "../auth/cookies";
import { SessionService } from "../auth/session.service";
import { API_ENV } from "../env";
import { PrismaService } from "../prisma/prisma.service";
import { PresenceService } from "./presence.service";
import { SocketSessionRegistry } from "./socket-session.registry";

interface Audience {
  userIds?: string[];
}

@Injectable()
export class RealtimeGateway implements OnModuleDestroy {
  private io?: Server;
  private pulse?: NodeJS.Timeout;
  private readonly typingTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly sessions: SessionService,
    private readonly access: AccessService,
    private readonly presence: PresenceService,
    private readonly prisma: PrismaService,
    private readonly sockets: SocketSessionRegistry,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  attach(io: Server): void {
    this.io = io;
    this.sockets.attach(io);
    io.use((socket, next) => {
      void this.authenticate(socket)
        .then(() => next())
        .catch((error: unknown) => {
          const message = error instanceof Error ? error.message : "Authentication required";
          next(new Error(message));
        });
    });
    io.on("connection", (socket) => {
      void this.onConnection(socket);
    });
    this.pulse = setInterval(() => {
      for (const socket of io.sockets.sockets.values()) {
        void this.revalidate(socket);
      }
    }, 30_000);
    this.pulse.unref?.();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.pulse) clearInterval(this.pulse);
    for (const timer of this.typingTimers.values()) clearTimeout(timer);
    this.typingTimers.clear();
    if (this.io) await this.io.close();
  }

  messageCreated(message: MessageView, audience: Audience): void {
    this.emitMessage("message:create", { message }, message.conversationId, audience);
  }

  messageUpdated(message: MessageView, audience: Audience): void {
    this.emitMessage("message:update", { message }, message.conversationId, audience);
  }

  messageDeleted(conversationId: string, messageId: string, audience: Audience): void {
    this.emitMessage("message:delete", { conversationId, messageId }, conversationId, audience);
  }

  pinUpdated(event: { conversationId: string; messageId: string; pinned: boolean }, audience: Audience): void {
    this.emitMessage("pin:update", event, event.conversationId, audience);
  }

  reactionUpdated(event: ReactionUpdateEvent, audience: Audience): void {
    this.emitMessage("reaction:update", event, event.conversationId, audience);
  }

  pollUpdated(event: PollUpdateEvent, audience: Audience): void {
    this.emitMessage("poll:update", event, event.conversationId, audience);
  }

  threadUpdated(event: ThreadUpdateEvent, audience: Audience): void {
    this.emitMessage("thread:update", event, event.parentConversationId, audience);
  }

  notificationCreated(userId: string, notification: NotificationView): void {
    this.io?.to(`user:${userId}`).emit("notification:create", { notification });
  }

  voiceChanged(userIds: string[], event: VoiceChangedEvent): void {
    if (!this.io) return;
    for (const userId of userIds) {
      this.io.to(`user:${userId}`).emit("voice:changed", event);
    }
  }

  async publishPresence(userId: string): Promise<void> {
    if (!this.io) return;
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { customStatus: true },
    });
    const record = await this.presence.read(userId);
    const payload: RealtimePresenceEvent = {
      userId,
      status: this.presence.statusOf(record),
      customStatus: user?.customStatus ?? record?.customStatus ?? null,
    };
    const [memberships, friends] = await Promise.all([
      this.prisma.communityMember.findMany({ where: { userId }, select: { communityId: true } }),
      this.prisma.userRelation.findMany({
        where: { fromUserId: userId, kind: "friend" },
        select: { toUserId: true },
      }),
    ]);
    for (const membership of memberships) {
      this.io.to(`community:${membership.communityId}`).emit("presence", payload);
    }
    for (const friend of friends) {
      this.io.to(`user:${friend.toUserId}`).emit("presence", payload);
    }
    this.io.to(`user:${userId}`).emit("presence", payload);
  }

  private emitMessage(event: string, payload: unknown, _conversationId: string, audience: Audience): void {
    if (!this.io) return;
    const rooms = new Set<string>();
    for (const userId of audience.userIds ?? []) rooms.add(`user:${userId}`);
    for (const room of rooms) this.io.to(room).emit(event, payload);
  }

  private async authenticate(socket: Socket): Promise<void> {
    const token = tokenFromHandshake(socket, this.env.SESSION_COOKIE_NAME);
    if (!token) throw new Error("Authentication required");
    const user = await this.sessions.resolve(token);
    if (!user) throw new Error("Authentication required");
    socket.data.userId = user.id;
    socket.data.sessionToken = token;
    socket.data.displayName = user.displayName;
    socket.data.preference = user.status;
    socket.data.customStatus = user.customStatus;
  }

  private async revalidate(socket: Socket): Promise<void> {
    const token = socket.data.sessionToken as string | undefined;
    const userId = socket.data.userId as string | undefined;
    if (!token || !userId) {
      socket.disconnect(true);
      return;
    }
    const user = await this.sessions.resolve(token);
    if (!user || user.id !== userId) {
      socket.disconnect(true);
      return;
    }
    await this.presence.touch(userId);
  }

  private async onConnection(socket: Socket): Promise<void> {
    const userId = socket.data.userId as string;
    const preference = socket.data.preference as "online" | "idle" | "dnd" | "offline";
    const customStatus = (socket.data.customStatus as string | null) ?? null;
    await this.presence.connect(userId, preference, customStatus);
    await socket.join(`user:${userId}`);
    const memberships = await this.prisma.communityMember.findMany({
      where: { userId },
      select: { communityId: true },
    });
    for (const membership of memberships) {
      try {
        await this.access.assertCommunity(userId, membership.communityId, Permission.ViewCommunity);
        await socket.join(`community:${membership.communityId}`);
      } catch {
        // Membership without ViewCommunity does not receive community presence.
      }
    }
    await this.publishPresence(userId);
    socket.emit("ready", { userId });

    socket.on("disconnect", () => {
      void this.onDisconnect(userId);
    });
    socket.on("presence:ping", () => {
      void this.presence.touch(userId);
    });
    socket.on("community:join", (payload: unknown) => {
      void this.joinCommunity(socket, userId, payload);
    });
    socket.on("conversation:join", (payload: unknown) => {
      void this.joinConversation(socket, userId, payload);
    });
    socket.on("conversation:leave", (payload: unknown) => {
      const parsed = socketConversationSchema.safeParse(payload);
      if (!parsed.success) return;
      void socket.leave(`conversation:${parsed.data.conversationId}`);
    });
    socket.on("typing:start", (payload: unknown) => {
      void this.typing(socket, userId, payload);
    });
  }

  private async onDisconnect(userId: string): Promise<void> {
    await this.presence.disconnect(userId);
    await this.publishPresence(userId);
  }

  private async joinCommunity(socket: Socket, userId: string, payload: unknown): Promise<void> {
    const parsed = socketCommunitySchema.safeParse(payload);
    if (!parsed.success) {
      socket.emit("realtime:error", { message: "Validation failed" });
      return;
    }
    try {
      await this.access.assertCommunity(userId, parsed.data.communityId, Permission.ViewCommunity);
      await socket.join(`community:${parsed.data.communityId}`);
    } catch (error) {
      socket.emit("realtime:error", { message: readableError(error) });
    }
  }

  private async joinConversation(socket: Socket, userId: string, payload: unknown): Promise<void> {
    const parsed = socketConversationSchema.safeParse(payload);
    if (!parsed.success) {
      socket.emit("realtime:error", { message: "Validation failed" });
      return;
    }
    try {
      await this.access.assertConversation(userId, parsed.data.conversationId, "read");
      await socket.join(`conversation:${parsed.data.conversationId}`);
    } catch (error) {
      socket.emit("realtime:error", { message: readableError(error) });
    }
  }

  private async typing(socket: Socket, userId: string, payload: unknown): Promise<void> {
    const parsed = socketConversationSchema.safeParse(payload);
    if (!parsed.success) return;
    try {
      await this.access.assertConversation(userId, parsed.data.conversationId, "write");
    } catch (error) {
      socket.emit("realtime:error", { message: readableError(error) });
      return;
    }
    const conversationId = parsed.data.conversationId;
    const displayName = String(socket.data.displayName ?? "Someone");
    socket.to(`conversation:${conversationId}`).emit("typing", {
      conversationId,
      userId,
      displayName,
      active: true,
    });
    const key = `${conversationId}:${userId}`;
    const existing = this.typingTimers.get(key);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.typingTimers.delete(key);
      this.io?.to(`conversation:${conversationId}`).emit("typing", {
        conversationId,
        userId,
        displayName,
        active: false,
      });
    }, 5_000);
    this.typingTimers.set(key, timer);
  }
}

function tokenFromHandshake(socket: Socket, cookieName: string): string | null {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) return authToken.trim();
  const header = socket.handshake.headers.authorization;
  if (typeof header === "string" && header.toLowerCase().startsWith("bearer ")) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  const cookieHeader = socket.handshake.headers.cookie;
  const raw = Array.isArray(cookieHeader) ? cookieHeader.join("; ") : cookieHeader;
  return tokenFromCookieHeader(raw, cookieName);
}

function readableError(error: unknown): string {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    if (typeof body === "string") return body;
    if (body && typeof body === "object" && "message" in body) {
      const message = (body as { message?: unknown }).message;
      if (typeof message === "string") return message;
    }
  }
  if (error instanceof Error && error.message) return error.message;
  return "Request failed";
}

export function socketServer(httpServer: unknown, origins: string[]): Server {
  return new Server(httpServer as never, {
    path: "/socket.io",
    cors: { origin: origins, credentials: true },
    transports: ["websocket", "polling"],
  });
}
