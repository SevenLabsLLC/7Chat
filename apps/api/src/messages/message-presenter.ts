import { Injectable } from "@nestjs/common";
import type { MessageView, PollView, ReactionSummary, ThreadSummary } from "@7chat/types";
import type { Message, User } from "@prisma/client";
import { toAttachment } from "../attachments/attachments.service";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";

const messageInclude = {
  author: true,
  mentions: { include: { user: { select: { id: true, username: true } } } },
  replyTo: {
    select: { id: true, content: true, deletedAt: true, webhookName: true, author: { select: { displayName: true } } },
  },
} as const;

export { messageInclude };

export type MessageRow = Message & {
  author: User;
  mentions: Array<{ userId: string; user: { id: string; username: string } }>;
  replyTo: { id: string; content: string; deletedAt: Date | null; webhookName: string | null; author: { displayName: string } } | null;
};

@Injectable()
export class MessagePresenter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
  ) {}

  async present(userId: string, rows: MessageRow[]): Promise<MessageView[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const [profiles, attachments, reactions, polls, bookmarks, threads, pins] = await Promise.all([
      this.users.profilesFor(rows.map((row) => row.author), userId),
      this.prisma.attachment.findMany({ where: { messageId: { in: ids } }, orderBy: { createdAt: "asc" } }),
      this.prisma.reaction.findMany({ where: { messageId: { in: ids } }, orderBy: { createdAt: "asc" } }),
      this.prisma.poll.findMany({
        where: { messageId: { in: ids } },
        include: { options: { orderBy: { position: "asc" } }, votes: true },
      }),
      this.prisma.bookmark.findMany({ where: { userId, messageId: { in: ids } }, select: { messageId: true } }),
      this.threadSummaries(userId, ids),
      this.prisma.messagePin.findMany({ where: { messageId: { in: ids } }, select: { messageId: true } }),
    ]);
    const bookmarked = new Set(bookmarks.map((row) => row.messageId));
    const pinned = new Set(pins.map((row) => row.messageId));
    const attachmentsByMessage = groupBy(attachments, (row) => row.messageId ?? "");
    const reactionsByMessage = groupBy(reactions, (row) => row.messageId);
    const pollsByMessage = new Map(polls.map((poll) => [poll.messageId, poll]));

    return rows.flatMap((row) => {
      const profile = profiles.get(row.authorId);
      if (!profile) return [];
      const webhook = row.webhookName ? { id: row.webhookId, name: row.webhookName } : null;
      const author = webhook ? { ...profile, displayName: webhook.name } : profile;
      const deleted = row.deletedAt != null;
      const poll = pollsByMessage.get(row.id);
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
                authorName: row.replyTo.webhookName ?? row.replyTo.author.displayName,
                excerpt: row.replyTo.deletedAt ? null : excerpt(row.replyTo.content),
              }
            : null,
          mentions: row.mentions.map((mention) => ({ userId: mention.userId, username: mention.user.username })),
          attachments: deleted ? [] : (attachmentsByMessage.get(row.id) ?? []).map(toAttachment),
          reactions: deleted ? [] : summarizeReactions(reactionsByMessage.get(row.id) ?? []),
          poll: deleted || !poll ? null : toPoll(poll, userId),
          thread: threads.get(row.id) ?? null,
          bookmarked: bookmarked.has(row.id),
          pinned: pinned.has(row.id),
          createdAt: row.createdAt.toISOString(),
          editedAt: row.editedAt?.toISOString() ?? null,
          webhook,
        },
      ];
    });
  }

  private async threadSummaries(userId: string, messageIds: string[]): Promise<Map<string, ThreadSummary>> {
    const threads = await this.prisma.conversation.findMany({
      where: { kind: "thread", parentMessageId: { in: messageIds } },
      select: { id: true, parentMessageId: true, _count: { select: { messages: true } } },
    });
    const unread = await this.unreadCounts(
      userId,
      threads.map((thread) => thread.id),
    );
    const summaries = new Map<string, ThreadSummary>();
    for (const thread of threads) {
      if (!thread.parentMessageId) continue;
      summaries.set(thread.parentMessageId, {
        id: thread.id,
        replyCount: thread._count.messages,
        unreadCount: unread.get(thread.id) ?? 0,
      });
    }
    return summaries;
  }

  private async unreadCounts(userId: string, conversationIds: string[]): Promise<Map<string, number>> {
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
}

function summarizeReactions(rows: Array<{ emoji: string; userId: string }>): ReactionSummary[] {
  const grouped = new Map<string, string[]>();
  for (const row of rows) {
    const users = grouped.get(row.emoji) ?? [];
    users.push(row.userId);
    grouped.set(row.emoji, users);
  }
  return [...grouped.entries()].map(([emoji, userIds]) => ({ emoji, count: userIds.length, userIds }));
}

function toPoll(
  poll: {
    id: string;
    question: string;
    closedAt: Date | null;
    options: Array<{ id: string; label: string }>;
    votes: Array<{ optionId: string; userId: string }>;
  },
  userId: string,
): PollView {
  const closed = poll.closedAt != null;
  return {
    id: poll.id,
    question: poll.question,
    closed,
    voteChangeAllowed: !closed,
    options: poll.options.map((option) => ({
      id: option.id,
      label: option.label,
      count: poll.votes.filter((vote) => vote.optionId === option.id).length,
    })),
    myOptionId: poll.votes.find((vote) => vote.userId === userId)?.optionId ?? null,
  };
}

function groupBy<T>(rows: T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const list = map.get(id) ?? [];
    list.push(row);
    map.set(id, list);
  }
  return map;
}

export function excerpt(content: string): string {
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length > 140 ? `${flat.slice(0, 137)}…` : flat;
}
