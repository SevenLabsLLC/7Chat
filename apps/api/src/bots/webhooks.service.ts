import { timingSafeEqual } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Permission } from "@7chat/permissions";
import type { CreatedIncomingWebhook, IncomingWebhookView, MessageView } from "@7chat/types";
import type { CreateWebhookInput, WebhookMessageInput } from "@7chat/validation";
import { AccessService } from "../access/access.service";
import { generateSessionToken, hashSessionToken } from "../auth/session-token";
import { MessagesService } from "../messages/messages.service";
import { PrismaService } from "../prisma/prisma.service";

const MAX_WEBHOOKS_PER_CHANNEL = 10;

@Injectable()
export class WebhooksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly messages: MessagesService,
  ) {}

  async list(userId: string, communityId: string): Promise<{ webhooks: IncomingWebhookView[] }> {
    await this.assertPerson(userId);
    await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    const rows = await this.prisma.incomingWebhook.findMany({
      where: { communityId, revokedAt: null },
      orderBy: { createdAt: "asc" },
    });
    return { webhooks: rows.map(presentWebhook) };
  }

  async create(userId: string, communityId: string, channelId: string, input: CreateWebhookInput): Promise<CreatedIncomingWebhook> {
    await this.assertPerson(userId);
    const loaded = await this.access.assertChannel(userId, channelId, Permission.ManageChannels);
    if (loaded.channel.communityId !== communityId) throw new NotFoundException("Channel not found");
    if (loaded.channel.type !== "text") {
      throw new BadRequestException("Incoming webhooks post in text channels");
    }
    const live = await this.prisma.incomingWebhook.count({ where: { channelId, revokedAt: null } });
    if (live >= MAX_WEBHOOKS_PER_CHANNEL) {
      throw new BadRequestException("This channel already has 10 incoming webhooks");
    }
    const token = generateSessionToken();
    const row = await this.prisma.incomingWebhook.create({
      data: {
        communityId,
        channelId,
        name: input.name,
        tokenHash: hashSessionToken(token),
        createdById: userId,
      },
    });
    return {
      ...presentWebhook(row),
      token,
      executePath: `/api/v1/webhooks/${row.id}/${token}`,
    };
  }

  async revoke(userId: string, communityId: string, webhookId: string): Promise<{ ok: true }> {
    await this.assertPerson(userId);
    await this.access.assertCommunity(userId, communityId, Permission.ManageChannels);
    const row = await this.prisma.incomingWebhook.findFirst({ where: { id: webhookId, communityId } });
    if (!row || row.revokedAt) throw new NotFoundException("Webhook not found");
    await this.prisma.incomingWebhook.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  async execute(webhookId: string, token: string, input: WebhookMessageInput): Promise<MessageView> {
    const row = await this.prisma.incomingWebhook.findUnique({
      where: { id: webhookId },
      include: { channel: { include: { conversation: { select: { id: true } } } } },
    });
    const presented = hashSessionToken(token);
    if (!row || row.revokedAt || !hashesMatch(row.tokenHash, presented) || !row.channel.conversation) {
      throw new NotFoundException("Webhook not found");
    }
    if (row.channel.type !== "text") {
      throw new BadRequestException("Incoming webhooks post in text channels");
    }
    return this.messages.createIncomingWebhookMessage({
      actorId: row.createdById,
      conversationId: row.channel.conversation.id,
      communityId: row.communityId,
      channelId: row.channelId,
      content: input.content,
      webhook: { id: row.id, name: input.displayName?.trim() || row.name },
    });
  }

  private async assertPerson(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { bot: true } });
    if (!user || user.bot) throw new ForbiddenException("Bot accounts cannot call this route");
  }
}

function presentWebhook(row: {
  id: string;
  communityId: string;
  channelId: string;
  name: string;
  createdAt: Date;
}): IncomingWebhookView {
  return {
    id: row.id,
    communityId: row.communityId,
    channelId: row.channelId,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
  };
}

function hashesMatch(stored: string, computed: string): boolean {
  const left = Buffer.from(stored);
  const right = Buffer.from(computed);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
