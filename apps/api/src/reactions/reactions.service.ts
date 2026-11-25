import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { ReactionSummary } from "@7chat/types";
import { AccessService } from "../access/access.service";
import { audienceOf } from "../messages/messages.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";

@Injectable()
export class ReactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async add(userId: string, conversationId: string, messageId: string, emoji: string) {
    const access = await this.access.assertConversation(userId, conversationId, "write");
    await this.requireLiveMessage(conversationId, messageId);
    await this.prisma.reaction.upsert({
      where: { messageId_userId_emoji: { messageId, userId, emoji } },
      create: { messageId, userId, emoji },
      update: {},
    });
    return this.publish(conversationId, messageId, access);
  }

  async remove(userId: string, conversationId: string, messageId: string, emoji: string) {
    const access = await this.access.assertConversation(userId, conversationId, "write");
    await this.requireLiveMessage(conversationId, messageId);
    await this.prisma.reaction.deleteMany({ where: { messageId, userId, emoji } });
    return this.publish(conversationId, messageId, access);
  }

  private async publish(
    conversationId: string,
    messageId: string,
    access: Awaited<ReturnType<AccessService["assertConversation"]>>,
  ) {
    const reactions = await this.summary(messageId);
    const payload = { conversationId, messageId, reactions };
    this.realtime.reactionUpdated(payload, audienceOf(access));
    return payload;
  }

  private async summary(messageId: string): Promise<ReactionSummary[]> {
    const rows = await this.prisma.reaction.findMany({
      where: { messageId },
      orderBy: { createdAt: "asc" },
    });
    const grouped = new Map<string, string[]>();
    for (const row of rows) {
      const users = grouped.get(row.emoji) ?? [];
      users.push(row.userId);
      grouped.set(row.emoji, users);
    }
    return [...grouped.entries()].map(([emoji, userIds]) => ({ emoji, count: userIds.length, userIds }));
  }

  private async requireLiveMessage(conversationId: string, messageId: string) {
    const message = await this.prisma.message.findFirst({ where: { id: messageId, conversationId } });
    if (!message) throw new NotFoundException("Message not found");
    if (message.deletedAt) throw new BadRequestException("That message was deleted");
    return message;
  }
}
