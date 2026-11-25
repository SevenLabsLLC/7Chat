import { Injectable, NotFoundException } from "@nestjs/common";
import type { NotificationPreferenceView, NotificationView } from "@7chat/types";
import type { NotificationPreferenceInput } from "@7chat/validation";
import type { Notification } from "@prisma/client";
import { AccessService } from "../access/access.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async list(userId: string): Promise<{ notifications: NotificationView[]; unreadCount: number }> {
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { updatedAt: "desc" },
        take: 50,
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);
    return { notifications: rows.map(toView), unreadCount };
  }

  async markRead(userId: string, notificationId: string) {
    const row = await this.prisma.notification.findFirst({ where: { id: notificationId, userId } });
    if (!row) throw new NotFoundException("Notification not found");
    if (!row.readAt) {
      await this.prisma.notification.update({ where: { id: row.id }, data: { readAt: new Date() } });
    }
    return { ok: true as const };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true as const };
  }

  async preferences(userId: string): Promise<NotificationPreferenceView> {
    const row = await this.prisma.notificationPreference.findUnique({ where: { userId } });
    return presentPreference(row);
  }

  async updatePreferences(userId: string, input: NotificationPreferenceInput): Promise<NotificationPreferenceView> {
    const row = await this.prisma.notificationPreference.upsert({
      where: { userId },
      create: {
        userId,
        quietHoursStart: input.quietHoursStart ?? null,
        quietHoursEnd: input.quietHoursEnd ?? null,
        quietHoursZone: input.quietHoursZone ?? null,
      },
      update: {
        quietHoursStart: input.quietHoursStart,
        quietHoursEnd: input.quietHoursEnd,
        quietHoursZone: input.quietHoursZone,
      },
    });
    return presentPreference(row);
  }

  async onMessage(input: {
    conversationId: string;
    authorId: string;
    authorName: string;
    messageId: string;
    excerpt: string;
    mentionUserIds: string[];
    replyToId: string | null;
    replyToAuthorId: string | null;
    communityId: string | null;
    channelId: string | null;
  }) {
    const mentioned = new Set(input.mentionUserIds.filter((id) => id !== input.authorId));
    const targets: Array<{ userId: string; kind: "mention" | "reply"; groupKey: string; title: string }> = [];
    for (const userId of mentioned) {
      targets.push({
        userId,
        kind: "mention",
        groupKey: `mention:${input.conversationId}`,
        title: `${input.authorName} mentioned you`,
      });
    }
    if (
      input.replyToAuthorId &&
      input.replyToId &&
      input.replyToAuthorId !== input.authorId &&
      !mentioned.has(input.replyToAuthorId)
    ) {
      targets.push({
        userId: input.replyToAuthorId,
        kind: "reply",
        groupKey: `reply:${input.replyToId}`,
        title: `${input.authorName} replied to you`,
      });
    }
    for (const target of targets) {
      if (!(await this.access.canReadConversation(target.userId, input.conversationId))) continue;
      if (await this.isMuted(target.userId, input.conversationId)) continue;
      await this.upsert({
        userId: target.userId,
        kind: target.kind,
        groupKey: target.groupKey,
        actorId: input.authorId,
        title: target.title,
        body: input.excerpt,
        communityId: input.communityId,
        channelId: input.channelId,
        conversationId: input.conversationId,
        messageId: input.messageId,
      });
    }
  }

  async friendRequest(input: { recipientId: string; actorId: string; actorName: string; relationId: string }) {
    await this.upsert({
      userId: input.recipientId,
      kind: "friend_request",
      groupKey: `friend_request:${input.actorId}`,
      actorId: input.actorId,
      title: "Friend request",
      body: `${input.actorName} sent you a friend request`,
      communityId: null,
      channelId: null,
      conversationId: null,
      messageId: null,
      relationId: input.relationId,
    });
  }

  private async isMuted(userId: string, conversationId: string): Promise<boolean> {
    const direct = await this.prisma.conversationMute.findUnique({
      where: { userId_conversationId: { userId, conversationId } },
      select: { userId: true },
    });
    if (direct) return true;
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { parentMessage: { select: { conversationId: true } } },
    });
    const parentId = conversation?.parentMessage?.conversationId;
    if (!parentId) return false;
    const parent = await this.prisma.conversationMute.findUnique({
      where: { userId_conversationId: { userId, conversationId: parentId } },
      select: { userId: true },
    });
    return parent != null;
  }

  private async upsert(input: {
    userId: string;
    kind: "mention" | "reply" | "friend_request";
    groupKey: string;
    actorId: string;
    title: string;
    body: string;
    communityId: string | null;
    channelId: string | null;
    conversationId: string | null;
    messageId: string | null;
    relationId?: string;
  }) {
    const existing = await this.prisma.notification.findFirst({
      where: { userId: input.userId, groupKey: input.groupKey, readAt: null },
    });
    const data = {
      kind: input.kind,
      actorId: input.actorId,
      title: input.title,
      body: input.body,
      communityId: input.communityId,
      channelId: input.channelId,
      conversationId: input.conversationId,
      messageId: input.messageId,
      relationId: input.relationId ?? null,
    };
    const row = existing
      ? await this.prisma.notification.update({ where: { id: existing.id }, data })
      : await this.prisma.notification.create({ data: { userId: input.userId, groupKey: input.groupKey, ...data } });
    this.realtime.notificationCreated(input.userId, toView(row));
  }
}

function toView(row: Notification): NotificationView {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    actorId: row.actorId,
    communityId: row.communityId,
    channelId: row.channelId,
    conversationId: row.conversationId,
    messageId: row.messageId,
    read: row.readAt != null,
    createdAt: row.updatedAt.toISOString(),
  };
}

function presentPreference(
  row: { quietHoursStart: number | null; quietHoursEnd: number | null; quietHoursZone: string | null } | null,
): NotificationPreferenceView {
  return {
    quietHoursStart: row?.quietHoursStart ?? null,
    quietHoursEnd: row?.quietHoursEnd ?? null,
    quietHoursZone: row?.quietHoursZone ?? null,
    quietHoursEnforced: false,
    email: "not_implemented",
    browserPush: "not_implemented",
  };
}
