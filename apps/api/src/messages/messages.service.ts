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
import { Permission, hasPermission, resolveChannelPermissions, type RoleGrant } from "@7chat/permissions";
import type { ConversationDetail, ConversationSummary, MessagePage, MessageView, PublicProfile } from "@7chat/types";
import type { CreateConversationInput, CreateMessageInput, MessageQuery } from "@7chat/validation";
import { AccessService, type ConversationAccess } from "../access/access.service";
import { API_ENV } from "../env";
import { ModerationService } from "../moderation/moderation.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";
import { throwIfRedisRateLimitUnavailable } from "../redis/rate-limit";
import { RedisService } from "../redis/redis.service";
import { UsersService } from "../users/users.service";
import { excerpt, messageInclude, MessagePresenter } from "./message-presenter";
import { parseMentionUsernames } from "./mentions";

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly users: UsersService,
    private readonly realtime: RealtimeGateway,
    private readonly redis: RedisService,
    private readonly presenter: MessagePresenter,
    private readonly notifications: NotificationsService,
    private readonly moderation: ModerationService,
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
    const profiles = await this.users.profilesFor(users, userId);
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
    const actor = await this.prisma.user.findUnique({ where: { id: userId }, select: { bot: true } });
    if (actor?.bot) throw new ForbiddenException("Bot accounts cannot open direct messages");
    if (input.kind === "dm") return this.openDm(userId, input.username);
    return this.openGroup(userId, input.usernames, input.name);
  }

  async createIncomingWebhookMessage(input: {
    actorId: string;
    conversationId: string;
    communityId: string;
    channelId: string;
    content: string;
    webhook: { id: string; name: string };
  }): Promise<MessageView> {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: input.conversationId },
      include: { channel: { select: { id: true, communityId: true, type: true } } },
    });
    if (
      !conversation ||
      conversation.kind !== "channel" ||
      !conversation.channel ||
      conversation.channel.id !== input.channelId ||
      conversation.channel.communityId !== input.communityId ||
      conversation.channel.type !== "text"
    ) {
      throw new BadRequestException("Incoming webhooks post in text channels");
    }
    const content = input.content.trim();
    await this.moderation.assertContent(input.actorId, input.communityId, input.channelId, content);
    const mentioned = await this.lookupMentions(content);
    const createdId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId: input.conversationId,
          authorId: input.actorId,
          content,
          webhookId: input.webhook.id,
          webhookName: input.webhook.name,
          mentions: { create: mentioned.map((user) => ({ userId: user.id })) },
        },
      });
      await tx.conversation.update({ where: { id: input.conversationId }, data: { updatedAt: new Date() } });
      return created.id;
    });
    const view = await this.presentById(input.actorId, input.conversationId, createdId);
    await this.notifications.onMessage({
      conversationId: input.conversationId,
      authorId: input.actorId,
      authorName: view.author.displayName,
      messageId: view.id,
      excerpt: excerpt(content),
      mentionUserIds: view.mentions.map((mention) => mention.userId),
      replyToId: null,
      replyToAuthorId: null,
      communityId: input.communityId,
      channelId: input.channelId,
    });
    const userIds = await this.access.channelViewerIds(input.communityId, input.channelId);
    this.realtime.messageCreated(view, { userIds });
    return view;
  }

  /**
   * People who can read this conversation. Direct and group chats use the
   * member list. A channel, and a thread on a channel, uses members who
   * still have ViewChannel, so a private channel does not suggest everyone.
   */
  async mentionCandidates(userId: string, conversationId: string): Promise<{ people: PublicProfile[] }> {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    const users =
      access.communityId && access.channelId
        ? await this.channelAudience(access.communityId, access.channelId)
        : await this.prisma.user.findMany({ where: { id: { in: access.memberIds } } });
    const profiles = await this.users.profilesFor(users, userId);
    const people = users.flatMap((user) => {
      const profile = profiles.get(user.id);
      return profile ? [profile] : [];
    });
    people.sort((a, b) => a.username.localeCompare(b.username) || a.id.localeCompare(b.id));
    return { people };
  }

  async get(userId: string, conversationId: string): Promise<ConversationDetail> {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { members: { include: { user: true } } },
    });
    if (!conversation) throw new NotFoundException("Conversation not found");
    const profiles = await this.users.profilesFor(
      conversation.members.map((member) => member.user),
      userId,
    );
    const unread = await this.unreadMap(userId, [conversationId]);
    const mute = await this.prisma.conversationMute.findUnique({
      where: { userId_conversationId: { userId, conversationId } },
      select: { userId: true },
    });
    return {
      id: conversation.id,
      kind: conversation.kind,
      name: conversation.name,
      communityId: access.communityId,
      channelId: access.channelId,
      canSend: access.channelType === "forum" ? false : hasPermission(access.permissions, Permission.SendMessages),
      canPin: this.canPin(access),
      muted: mute != null,
      members: conversation.members.flatMap((member) => {
        const profile = profiles.get(member.userId);
        return profile ? [profile] : [];
      }),
      unreadCount: unread.get(conversationId) ?? 0,
    };
  }

  async list(userId: string, conversationId: string, query: MessageQuery): Promise<MessagePage> {
    await this.access.assertConversation(userId, conversationId, "read");
    if (query.around) return this.listAround(userId, conversationId, query.around, query.limit);
    if (query.newer) return this.listNewer(userId, conversationId, query.newer, query.limit);
    let cursorMessage: { id: string; createdAt: Date } | null = null;
    if (query.cursor) {
      cursorMessage = await this.prisma.message.findFirst({
        where: { id: query.cursor, conversationId },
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
      take: query.limit + 1,
      include: messageInclude,
    });
    const hasMore = rows.length > query.limit;
    const page = (hasMore ? rows.slice(0, query.limit) : rows).slice().reverse();
    return {
      messages: await this.presenter.present(userId, page),
      nextCursor: hasMore ? (page[0]?.id ?? null) : null,
      newerCursor: null,
    };
  }

  private async listAround(userId: string, conversationId: string, messageId: string, limit: number): Promise<MessagePage> {
    const target = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      include: messageInclude,
    });
    if (!target) throw new NotFoundException("Message not found");
    const olderTake = Math.max(1, Math.floor(limit / 2));
    const newerTake = Math.max(0, limit - 1 - olderTake);
    const [older, newer] = await Promise.all([
      this.prisma.message.findMany({
        where: { conversationId, ...this.before(target) },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: olderTake + 1,
        include: messageInclude,
      }),
      newerTake > 0
        ? this.prisma.message.findMany({
            where: { conversationId, ...this.after(target) },
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            take: newerTake + 1,
            include: messageInclude,
          })
        : Promise.resolve([]),
    ]);
    const olderPage = older.slice(0, olderTake).reverse();
    const newerPage = newer.slice(0, newerTake);
    const page = [...olderPage, target, ...newerPage];
    return {
      messages: await this.presenter.present(userId, page),
      nextCursor: older.length > olderTake ? (page[0]?.id ?? null) : null,
      newerCursor: newer.length > newerTake ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  private async listNewer(userId: string, conversationId: string, messageId: string, limit: number): Promise<MessagePage> {
    const cursorMessage = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true, createdAt: true },
    });
    if (!cursorMessage) throw new BadRequestException("Unknown cursor");
    const rows = await this.prisma.message.findMany({
      where: { conversationId, ...this.after(cursorMessage) },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: limit + 1,
      include: messageInclude,
    });
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const oldest = page[0] ?? cursorMessage;
    const older = await this.prisma.message.findFirst({
      where: { conversationId, ...this.before(oldest) },
      select: { id: true },
    });
    return {
      messages: await this.presenter.present(userId, page),
      nextCursor: older ? oldest.id : null,
      newerCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  private before(message: { id: string; createdAt: Date }) {
    return {
      OR: [{ createdAt: { lt: message.createdAt } }, { createdAt: message.createdAt, id: { lt: message.id } }],
    };
  }

  private after(message: { id: string; createdAt: Date }) {
    return {
      OR: [{ createdAt: { gt: message.createdAt } }, { createdAt: message.createdAt, id: { gt: message.id } }],
    };
  }

  async create(
    userId: string,
    conversationId: string,
    input: CreateMessageInput,
    options?: { broadcast?: boolean },
  ): Promise<MessageView> {
    const access = await this.access.assertConversation(userId, conversationId, "write");
    if (access.channelType === "forum" && access.kind !== "thread") {
      throw new BadRequestException("Forum channels use posts, not channel messages");
    }
    await this.moderation.assertCanSend(userId, access, input.content?.trim() ?? "");
    const limit = await this.redis.hit(
      `msg:${userId}`,
      this.env.MESSAGE_RATE_LIMIT_MAX,
      this.env.MESSAGE_RATE_LIMIT_WINDOW_SECONDS,
    );
    throwIfRedisRateLimitUnavailable(limit);
    if (!limit.allowed) {
      throw new HttpException(
        { message: "You are sending messages too quickly", error: "Too Many Requests" },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    let replyToAuthorId: string | null = null;
    if (input.replyToId) {
      const reply = await this.prisma.message.findFirst({
        where: { id: input.replyToId, conversationId },
        select: { id: true, authorId: true },
      });
      if (!reply) throw new BadRequestException("Reply target is not in this conversation");
      replyToAuthorId = reply.authorId;
    }
    const attachmentIds = [...new Set(input.attachmentIds ?? [])];
    if (attachmentIds.length > 0) {
      const rows = await this.prisma.attachment.findMany({ where: { id: { in: attachmentIds } } });
      if (rows.length !== attachmentIds.length) {
        throw new BadRequestException("One or more attachments are not available");
      }
      for (const row of rows) {
        const sameCommunity = (row.communityId ?? null) === (access.communityId ?? null);
        if (row.ownerId !== userId || row.conversationId !== conversationId || row.messageId || !sameCommunity) {
          throw new BadRequestException("One or more attachments are not available");
        }
      }
    }
    const content = input.content?.trim() ?? "";
    const mentioned = await this.lookupMentions(content);
    const createdId = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          authorId: userId,
          content,
          replyToId: input.replyToId ?? null,
          mentions: { create: mentioned.map((user) => ({ userId: user.id })) },
        },
      });
      if (attachmentIds.length > 0) {
        const linked = await tx.attachment.updateMany({
          where: { id: { in: attachmentIds }, ownerId: userId, conversationId, messageId: null },
          data: { messageId: created.id },
        });
        if (linked.count !== attachmentIds.length) {
          throw new BadRequestException("One or more attachments are not available");
        }
      }
      await tx.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
      return created.id;
    });
    await this.markRead(userId, conversationId, createdId);
    const view = await this.presentById(userId, conversationId, createdId);
    await this.notifications.onMessage({
      conversationId,
      authorId: userId,
      authorName: view.author.displayName,
      messageId: view.id,
      excerpt: excerpt(content || view.attachments.map((item) => item.filename).join(", ") || "Attachment"),
      mentionUserIds: view.mentions.map((mention) => mention.userId),
      replyToId: input.replyToId ?? null,
      replyToAuthorId,
      communityId: access.communityId,
      channelId: access.channelId,
    });
    if (options?.broadcast !== false) {
      const audience = await this.realtimeAudience(access);
      this.realtime.messageCreated(view, audience);
      if (access.kind === "thread" && access.parentMessageId && access.parentConversationId) {
        const replyCount = await this.prisma.message.count({ where: { conversationId, deletedAt: null } });
        this.realtime.threadUpdated(
          {
            parentConversationId: access.parentConversationId,
            parentMessageId: access.parentMessageId,
            threadId: conversationId,
            replyCount,
            authorId: userId,
          },
          audience,
        );
      }
    }
    return view;
  }

  async presentById(userId: string, conversationId: string, messageId: string): Promise<MessageView> {
    const row = await this.prisma.message.findFirst({
      where: { id: messageId, conversationId },
      include: messageInclude,
    });
    if (!row) throw new NotFoundException("Message not found");
    const view = (await this.presenter.present(userId, [row]))[0];
    if (!view) throw new NotFoundException("Message not found");
    return view;
  }

  async edit(userId: string, conversationId: string, messageId: string, content: string): Promise<MessageView> {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    const existing = await this.requireMessage(conversationId, messageId);
    if (existing.deletedAt) throw new BadRequestException("That message was deleted");
    if (existing.webhookId) throw new BadRequestException("Webhook messages cannot be edited");
    if (existing.authorId !== userId) throw new ForbiddenException("You can only edit your own messages");
    await this.moderation.assertCanEdit(userId, access, content);
    const mentioned = await this.lookupMentions(content);
    await this.prisma.$transaction(async (tx) => {
      await tx.mention.deleteMany({ where: { messageId } });
      await tx.message.update({
        where: { id: messageId },
        data: {
          content,
          editedAt: new Date(),
          mentions: { create: mentioned.map((user) => ({ userId: user.id })) },
        },
      });
    });
    const view = await this.presentById(userId, conversationId, messageId);
    this.realtime.messageUpdated(view, await this.realtimeAudience(access));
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
    await this.prisma.$transaction([
      this.prisma.messagePin.deleteMany({ where: { messageId } }),
      this.prisma.message.update({ where: { id: messageId }, data: { deletedAt: new Date() } }),
    ]);
    this.realtime.messageDeleted(conversationId, messageId, await this.realtimeAudience(access));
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

  /**
   * Moves the read cursor to just before `messageId`, or just before the latest
   * message when the id is omitted. Unread counts then include that message when
   * it is from someone else.
   */
  async markUnread(userId: string, conversationId: string, messageId?: string) {
    await this.access.assertConversation(userId, conversationId, "read");
    const target = messageId
      ? await this.requireMessage(conversationId, messageId)
      : await this.prisma.message.findFirst({
          where: { conversationId },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        });
    if (!target) return { ok: true as const };
    const previous = await this.prisma.message.findFirst({
      where: { conversationId, ...this.before(target) },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, createdAt: true },
    });
    const lastReadAt = previous?.createdAt ?? new Date(target.createdAt.getTime() - 1);
    const lastReadMessageId = previous?.id ?? null;
    await this.prisma.readState.upsert({
      where: { userId_conversationId: { userId, conversationId } },
      create: { userId, conversationId, lastReadAt, lastReadMessageId },
      update: { lastReadAt, lastReadMessageId },
    });
    return { ok: true as const };
  }

  async listPins(userId: string, conversationId: string): Promise<{ messages: MessageView[] }> {
    await this.access.assertConversation(userId, conversationId, "read");
    const pins = await this.prisma.messagePin.findMany({
      where: { conversationId, message: { deletedAt: null } },
      orderBy: { pinnedAt: "desc" },
      include: { message: { include: messageInclude } },
    });
    return { messages: await this.presenter.present(userId, pins.map((pin) => pin.message)) };
  }

  async pin(userId: string, conversationId: string, messageId: string): Promise<MessageView> {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    if (!this.canPin(access)) throw new ForbiddenException("You cannot pin messages here");
    const existing = await this.requireMessage(conversationId, messageId);
    if (existing.deletedAt) throw new BadRequestException("That message was deleted");
    const already = await this.prisma.messagePin.findUnique({ where: { messageId } });
    if (!already) {
      const count = await this.prisma.messagePin.count({ where: { conversationId } });
      if (count >= 50) throw new BadRequestException("This conversation already has 50 pinned messages");
      await this.prisma.messagePin.create({
        data: { messageId, conversationId, pinnedById: userId },
      });
    }
    const view = await this.presentById(userId, conversationId, messageId);
    this.realtime.pinUpdated(
      { conversationId, messageId, pinned: true },
      await this.realtimeAudience(access),
    );
    return view;
  }

  async unpin(userId: string, conversationId: string, messageId: string): Promise<MessageView> {
    const access = await this.access.assertConversation(userId, conversationId, "read");
    if (!this.canPin(access)) throw new ForbiddenException("You cannot pin messages here");
    await this.requireMessage(conversationId, messageId);
    await this.prisma.messagePin.deleteMany({ where: { messageId, conversationId } });
    const view = await this.presentById(userId, conversationId, messageId);
    this.realtime.pinUpdated(
      { conversationId, messageId, pinned: false },
      await this.realtimeAudience(access),
    );
    return view;
  }

  async setMuted(userId: string, conversationId: string, muted: boolean) {
    await this.access.assertConversation(userId, conversationId, "read");
    if (muted) {
      await this.prisma.conversationMute.upsert({
        where: { userId_conversationId: { userId, conversationId } },
        create: { userId, conversationId },
        update: {},
      });
    } else {
      await this.prisma.conversationMute.deleteMany({ where: { userId, conversationId } });
    }
    return { muted };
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
    if (peer.bot) throw new BadRequestException("Bot accounts cannot join direct messages");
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
    if (peers.some((peer) => peer.bot)) throw new BadRequestException("Bot accounts cannot join direct messages");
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

  private async channelAudience(communityId: string, channelId: string) {
    const [community, assignments, channel] = await Promise.all([
      this.prisma.community.findUnique({
        where: { id: communityId },
        include: { roles: true, members: { include: { user: true } } },
      }),
      this.prisma.roleAssignment.findMany({
        where: { communityId },
        select: { userId: true, roleId: true },
      }),
      this.prisma.channel.findUnique({
        where: { id: channelId },
        include: { overrides: true },
      }),
    ]);
    if (!community || !channel || channel.communityId !== communityId) {
      throw new NotFoundException("Conversation not found");
    }
    const overrides = channel.overrides.map((override) => ({
      targetType: override.targetType,
      targetId: override.targetId,
      allow: override.allow,
      deny: override.deny,
    }));
    const rolesByUser = new Map<string, Set<string>>();
    for (const assignment of assignments) {
      const set = rolesByUser.get(assignment.userId) ?? new Set<string>();
      set.add(assignment.roleId);
      rolesByUser.set(assignment.userId, set);
    }
    return community.members.flatMap((member) => {
      const assigned = rolesByUser.get(member.userId) ?? new Set<string>();
      const grants: RoleGrant[] = community.roles
        .filter((role) => role.isDefault || assigned.has(role.id))
        .map((role) => ({
          id: role.id,
          allow: role.allow,
          deny: role.deny,
          position: role.position,
          isDefault: role.isDefault,
        }));
      const permissions = resolveChannelPermissions({
        isOwner: community.ownerId === member.userId,
        userId: member.userId,
        roles: grants,
        overrides,
      });
      return hasPermission(permissions, Permission.ViewChannel) ? [member.user] : [];
    });
  }

  private canPin(access: ConversationAccess): boolean {
    if (access.channelType === "forum") return false;
    if (!access.communityId) return true;
    return hasPermission(access.permissions, Permission.ManageCommunity);
  }

  private async requireMessage(conversationId: string, messageId: string) {
    const message = await this.prisma.message.findFirst({ where: { id: messageId, conversationId } });
    if (!message) throw new NotFoundException("Message not found");
    return message;
  }

  async realtimeAudience(access: ConversationAccess): Promise<{ userIds: string[] }> {
    return { userIds: await this.access.realtimeUserIds(access) };
  }
}

