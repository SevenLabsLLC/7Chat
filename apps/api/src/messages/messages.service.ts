import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import { Permission, hasPermission } from "@7chat/permissions";
import type { ConversationDetail, ConversationSummary, MessagePage, MessageView } from "@7chat/types";
import type { CreateConversationInput, CreateMessageInput } from "@7chat/validation";
import type { Message, User } from "@prisma/client";
import { AccessService, type ConversationAccess } from "../access/access.service";
import { API_ENV } from "../env";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { RedisService } from "../redis/redis.service";
import { UsersService } from "../users/users.service";
import { parseMentionUsernames } from "./mentions";

const messageInclude = {
  author: true,
  mentions: { include: { user: { select: { id: true, username: true } } } },
  replyTo: { select: { id: true, content: true, deletedAt: true, author: { select: { displayName: true } } } },
} as const;

type MessageRow = Message & {
  author: User;
  mentions: Array<{ userId: string; user: { id: string; username: string } }>;
  replyTo: { id: string; content: string; deletedAt: Date | null; author: { displayName: string } } | null;
};

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly users: UsersService,
    private readonly realtime: RealtimeGateway,
    private readonly redis: RedisService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async listConversations(userId: string): Promise<{ conversations: ConversationSummary[] }> {
    const memberships = await this.prisma.conversationMember.findMany({
      where: { userId, conversation: { kind: { in: ["dm", "group"] } } },
      include: {
        conversation: {
          include: {
            members: { include: { user: true } },
            messages: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1 },
          },
        },
      },
    });
    memberships.sort((a, b) => b.conversation.updatedAt.getTime() - a.conversation.updatedAt.getTime());
    const users = memberships.flatMap((membership) => membership.conversation.members.map((member) => member.user));
    const profiles = await this.users.profilesFor(users);
    const unread = await this.unreadMap(
      userId,
      memberships.map((membership) => membership.conversationId),
    );
    return {
      conversations: memberships.map((membership) => {
        const conversation = membership.conversation;
        const last = conversation.messages[0];
        return {
          id: conversation.id,
          kind: conversation.kind === "group" ? "group" : "dm",
          name: conversation.name,
          members: conversation.members.flatMap((member) => {
            const profile = profiles.get(member.userId);
            return profile ? [profile] : [];
          }),
          unreadCount: unread.get(conversation.id) ?? 0,
          lastMessage: last
            ? {
                id: last.id,
                content: last.deletedAt ? null : last.content,
                createdAt: last.createdAt.toISOString(),
                authorId: last.authorId,
              }
            : null,
        };
      }),
    };
  }

  async open(userId: string, input: CreateConversationInput) {
    if (input.kind === "dm") return this.openDm(userId, input.username);
    return this.openGroup(userId, input.usernames, input.name);
  }

  async get(userId: string, conversationId: string): Promise<ConversationDetail> {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { members: { include: { user: true } } },
    });
    if (!conversation) throw new NotFoundException("Conversation not found");
    const profiles = await this.users.profilesFor(conversation.members.map((member) => member.user));
    const unread = await this.unreadMap(userId, [conversationId]);
    return {
      id: conversation.id,
      kind: conversation.kind,
      name: conversation.name,
      communityId: access.communityId,
      channelId: access.channelId,
      canSend: access.kind === "channel" ? hasPermission(access.permissions, Permission.SendMessages) : true,
      members: conversation.members.flatMap((member) => {
        const profile = profiles.get(member.userId);
        return profile ? [profile] : [];
      }),
      unreadCount: unread.get(conversationId) ?? 0,
    };
  }

  async list(userId: string, conversationId: string, cursor: string | undefined, limit: number): Promise<MessagePage> {
    await this.access.assertConversation(userId, conversationId, "read");
    let cursorMessage: { id: string; createdAt: Date } | null = null;
    if (cursor) {
      cursorMessage = await this.prisma.message.findFirst({
        where: { id: cursor, conversationId },
        select: { id: true, createdAt: true },
      });
      if (!cursorMessage) throw new BadRequestException("Unknown cursor");
    }
    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
        ...(cursorMessage
          ? {
              OR: [
                { createdAt: { lt: cursorMessage.createdAt } },
                { createdAt: cursorMessage.createdAt, id: { lt: cursorMessage.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      include: messageInclude,
    });
    const hasMore = rows.length > limit;
    const page = (hasMore ? rows.slice(0, limit) : rows).slice().reverse();
    return {
      messages: await this.presentMany(page),
      nextCursor: hasMore ? (page[0]?.id ?? null) : null,
    };
  }

  async create(userId: string, conversationId: string, input: CreateMessageInput): Promise<MessageView> {
    const access = await this.access.assertConversation(userId, conversationId, "write");
    const limit = await this.redis.hit(
      `msg:${userId}`,
      this.env.MESSAGE_RATE_LIMIT_MAX,
      this.env.MESSAGE_RATE_LIMIT_WINDOW_SECONDS,
    );
    if (!limit.allowed) {
      throw new HttpException(
        { message: "You are sending messages too quickly", error: "Too Many Requests" },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (input.replyToId) {
      const reply = await this.prisma.message.findFirst({
        where: { id: input.replyToId, conversationId },
        select: { id: true },
      });
      if (!reply) throw new BadRequestException("Reply target is not in this conversation");
    }
    const mentioned = await this.lookupMentions(input.content);
    const created = await this.prisma.message.create({
      data: {
        conversationId,
        authorId: userId,
        content: input.content,
        replyToId: input.replyToId ?? null,
        mentions: { create: mentioned.map((user) => ({ userId: user.id })) },
      },
      include: messageInclude,
    });
    await this.prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
    await this.markRead(userId, conversationId, created.id);
    const view = (await this.presentMany([created]))[0];
    if (!view) throw new NotFoundException("Message not found");
    this.realtime.messageCreated(view, audienceOf(access));
    return view;
  }

  async edit(userId: string, conversationId: string, messageId: string, content: string): Promise<MessageView> {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    const existing = await this.requireMessage(conversationId, messageId);
    if (existing.deletedAt) throw new BadRequestException("That message was deleted");
    if (existing.authorId !== userId) throw new ForbiddenException("You can only edit your own messages");
    const mentioned = await this.lookupMentions(content);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.mention.deleteMany({ where: { messageId } });
      return tx.message.update({
        where: { id: messageId },
        data: {
          content,
          editedAt: new Date(),
          mentions: { create: mentioned.map((user) => ({ userId: user.id })) },
        },
        include: messageInclude,
      });
    });
    const view = (await this.presentMany([updated]))[0];
    if (!view) throw new NotFoundException("Message not found");
    this.realtime.messageUpdated(view, audienceOf(access));
    return view;
  }

  async remove(userId: string, conversationId: string, messageId: string) {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    const existing = await this.requireMessage(conversationId, messageId);
    if (existing.deletedAt) return { ok: true as const };
    const canModerate = access.kind === "channel" && hasPermission(access.permissions, Permission.ManageCommunity);
    if (existing.authorId !== userId && !canModerate) {
      throw new ForbiddenException("You cannot delete this message");
    }
    await this.prisma.message.update({ where: { id: messageId }, data: { deletedAt: new Date() } });
    this.realtime.messageDeleted(conversationId, messageId, audienceOf(access));
    return { ok: true as const };
  }

  async markRead(userId: string, conversationId: string, messageId?: string) {
    await this.access.assertConversation(userId, conversationId, "read");
    let lastReadAt = new Date();
    let lastReadMessageId = messageId ?? null;
    if (messageId) {
      const message = await this.requireMessage(conversationId, messageId);
      lastReadAt = message.createdAt;
    } else {
      const latest = await this.prisma.message.findFirst({
        where: { conversationId },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, createdAt: true },
      });
      if (!latest) return { ok: true as const };
      lastReadAt = latest.createdAt;
      lastReadMessageId = latest.id;
    }
    await this.prisma.readState.upsert({
      where: { userId_conversationId: { userId, conversationId } },
      create: { userId, conversationId, lastReadAt, lastReadMessageId },
      update: { lastReadAt, lastReadMessageId },
    });
    return { ok: true as const };
  }

  async unreadMap(userId: string, conversationIds: string[]): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    if (conversationIds.length === 0) return counts;
    const states = await this.prisma.readState.findMany({
      where: { userId, conversationId: { in: conversationIds } },
    });
    const readAt = new Map(states.map((state) => [state.conversationId, state.lastReadAt]));
    await Promise.all(
      conversationIds.map(async (conversationId) => {
        const since = readAt.get(conversationId);
        const count = await this.prisma.message.count({
          where: {
            conversationId,
            deletedAt: null,
            authorId: { not: userId },
            ...(since ? { createdAt: { gt: since } } : {}),
          },
        });
        counts.set(conversationId, count);
      }),
    );
    return counts;
  }

  private async openDm(userId: string, username: string) {
    const peer = await this.prisma.user.findUnique({ where: { username } });
    if (!peer) throw new NotFoundException("User not found");
    if (peer.id === userId) throw new BadRequestException("Choose someone else");
    if (await this.access.isBlocked(userId, peer.id)) {
      throw new ForbiddenException("You cannot message this person");
    }
    const candidates = await this.prisma.conversation.findMany({
      where: {
        kind: "dm",
        AND: [{ members: { some: { userId } } }, { members: { some: { userId: peer.id } } }],
      },
      include: { members: { select: { userId: true } } },
    });
    const existing = candidates.find((conversation) => conversation.members.length === 2);
    if (existing) return this.get(userId, existing.id);
    const created = await this.prisma.conversation.create({
      data: {
        kind: "dm",
        members: { create: [{ userId }, { userId: peer.id }] },
      },
    });
    return this.get(userId, created.id);
  }

  private async openGroup(userId: string, usernames: string[], name?: string) {
    const unique = [...new Set(usernames)];
    const peers = await this.prisma.user.findMany({ where: { username: { in: unique } } });
    if (peers.length !== unique.length) throw new NotFoundException("One or more usernames were not found");
    if (peers.some((peer) => peer.id === userId)) throw new BadRequestException("Leave yourself out of the list");
    for (const peer of peers) {
      if (await this.access.isBlocked(userId, peer.id)) {
        throw new ForbiddenException("You cannot message this person");
      }
    }
    const created = await this.prisma.conversation.create({
      data: {
        kind: "group",
        name: name ?? null,
        members: { create: [userId, ...peers.map((peer) => peer.id)].map((id) => ({ userId: id })) },
      },
    });
    return this.get(userId, created.id);
  }

  private async lookupMentions(content: string) {
    const names = parseMentionUsernames(content);
    if (names.length === 0) return [];
    return this.prisma.user.findMany({ where: { username: { in: names } }, select: { id: true, username: true } });
  }

  private async requireMessage(conversationId: string, messageId: string) {
    const message = await this.prisma.message.findFirst({ where: { id: messageId, conversationId } });
    if (!message) throw new NotFoundException("Message not found");
    return message;
  }

  private async presentMany(rows: MessageRow[]): Promise<MessageView[]> {
    const profiles = await this.users.profilesFor(rows.map((row) => row.author));
    return rows.flatMap((row) => {
      const author = profiles.get(row.authorId);
      if (!author) return [];
      const deleted = row.deletedAt != null;
      return [
        {
          id: row.id,
          conversationId: row.conversationId,
          author,
          content: deleted ? null : row.content,
          deleted,
          replyTo: row.replyTo
            ? {
                id: row.replyTo.id,
                authorName: row.replyTo.author.displayName,
                excerpt: row.replyTo.deletedAt ? null : excerpt(row.replyTo.content),
              }
            : null,
          mentions: row.mentions.map((mention) => ({ userId: mention.userId, username: mention.user.username })),
          createdAt: row.createdAt.toISOString(),
          editedAt: row.editedAt?.toISOString() ?? null,
        },
      ];
    });
  }
}

function audienceOf(access: ConversationAccess): { communityId?: string | null; userIds?: string[] } {
  if (access.kind === "channel") return { communityId: access.communityId };
  return { userIds: access.memberIds };
}

function excerpt(content: string): string {
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length > 140 ? `${flat.slice(0, 137)}…` : flat;
}
