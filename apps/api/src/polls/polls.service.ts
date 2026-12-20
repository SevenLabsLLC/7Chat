import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Permission, hasPermission } from "@7chat/permissions";
import type { MessageView, PollView } from "@7chat/types";
import type { CreatePollInput } from "@7chat/validation";
import { AccessService } from "../access/access.service";
import { MessagesService } from "../messages/messages.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimeGateway } from "../realtime/realtime.gateway";

@Injectable()
export class PollsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly messages: MessagesService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async create(userId: string, conversationId: string, input: CreatePollInput): Promise<MessageView> {
    const labels = input.options.map((option) => option.trim());
    const distinct = new Set(labels.map((label) => label.toLowerCase()));
    if (distinct.size !== labels.length) throw new BadRequestException("Poll options must be distinct");
    const message = await this.messages.create(userId, conversationId, { content: input.question }, { broadcast: false });
    await this.prisma.poll.create({
      data: {
        messageId: message.id,
        conversationId,
        authorId: userId,
        question: input.question,
        options: { create: labels.map((label, position) => ({ label, position })) },
      },
    });
    const view = await this.messages.presentById(userId, conversationId, message.id);
    const access = await this.access.assertConversation(userId, conversationId, "read");
    this.realtime.messageCreated(view, await this.messages.realtimeAudience(access));
    return view;
  }

  async vote(userId: string, pollId: string, optionId: string): Promise<PollView> {
    const poll = await this.requirePoll(pollId);
    const access = await this.access.assertConversation(userId, poll.conversationId, "write");
    if (poll.closedAt) throw new ConflictException("This poll is closed");
    if (!poll.options.some((option) => option.id === optionId)) {
      throw new BadRequestException("That option is not on this poll");
    }
    await this.prisma.pollVote.upsert({
      where: { pollId_userId: { pollId, userId } },
      create: { pollId, optionId, userId },
      update: { optionId },
    });
    return this.publish(poll.id, userId, access, optionId);
  }

  async close(userId: string, pollId: string): Promise<PollView> {
    const poll = await this.requirePoll(pollId);
    const access = await this.access.assertConversation(userId, poll.conversationId, "read");
    const canModerate = access.communityId != null && hasPermission(access.permissions, Permission.ManageCommunity);
    if (poll.authorId !== userId && !canModerate) throw new ForbiddenException("You cannot close this poll");
    if (!poll.closedAt) {
      await this.prisma.poll.update({ where: { id: poll.id }, data: { closedAt: new Date() } });
    }
    return this.publish(poll.id, userId, access, null);
  }

  private async publish(
    pollId: string,
    userId: string,
    access: Awaited<ReturnType<AccessService["assertConversation"]>>,
    optionId: string | null,
  ): Promise<PollView> {
    const poll = await this.requirePoll(pollId);
    const view = toPoll(poll, userId);
    const { myOptionId: _mine, ...rest } = view;
    this.realtime.pollUpdated(
      {
        conversationId: poll.conversationId,
        messageId: poll.messageId,
        actorId: userId,
        optionId,
        poll: rest,
      },
      await this.messages.realtimeAudience(access),
    );
    return view;
  }

  private async requirePoll(pollId: string) {
    const poll = await this.prisma.poll.findUnique({
      where: { id: pollId },
      include: { options: { orderBy: { position: "asc" } }, votes: true },
    });
    if (!poll) throw new NotFoundException("Poll not found");
    return poll;
  }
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
