import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { CreateThreadInput } from "@7chat/validation";
import { AccessService } from "../access/access.service";
import { MessagesService } from "../messages/messages.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class ThreadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly messages: MessagesService,
  ) {}

  async create(userId: string, conversationId: string, messageId: string, input: CreateThreadInput) {
    const access = await this.access.assertConversation(userId, conversationId, "write");
    if (access.kind === "thread") throw new BadRequestException("Reply inside the thread instead of starting another one");
    if (access.channelType === "forum") throw new BadRequestException("Forum channels use posts");
    const message = await this.prisma.message.findFirst({ where: { id: messageId, conversationId } });
    if (!message || message.deletedAt) throw new NotFoundException("Message not found");
    const existing = await this.prisma.conversation.findUnique({ where: { parentMessageId: messageId } });
    const threadId = existing
      ? existing.id
      : (
          await this.prisma.conversation.create({
            data: { kind: "thread", parentMessageId: messageId },
          })
        ).id;
    const reply = await this.messages.create(userId, threadId, { content: input.content });
    return { threadId, message: reply };
  }

  async list(userId: string, conversationId: string) {
    await this.access.assertConversation(userId, conversationId, "read");
    const threads = await this.prisma.conversation.findMany({
      where: { kind: "thread", parentMessage: { conversationId } },
      include: {
        parentMessage: {
          select: { id: true, content: true, deletedAt: true, author: { select: { displayName: true } } },
        },
        _count: { select: { messages: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    const unread = await this.messages.unreadMap(
      userId,
      threads.map((thread) => thread.id),
    );
    return {
      threads: threads.flatMap((thread) => {
        if (!thread.parentMessage) return [];
        const excerpt = thread.parentMessage.deletedAt
          ? null
          : thread.parentMessage.content.replace(/\s+/g, " ").trim().slice(0, 140);
        return [
          {
            id: thread.id,
            parentMessageId: thread.parentMessage.id,
            authorName: thread.parentMessage.author.displayName,
            starterExcerpt: excerpt,
            replyCount: thread._count.messages,
            unreadCount: unread.get(thread.id) ?? 0,
          },
        ];
      }),
    };
  }
}
