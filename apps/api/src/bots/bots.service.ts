import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { ApiEnv } from "@7chat/config";
import { Permission } from "@7chat/permissions";
import type {
  BotDetail,
  BotInstallView,
  BotSummary,
  BotTokenSummary,
  CommandInteractionView,
  CreatedBotToken,
  MessageView,
  SlashCommandView,
} from "@7chat/types";
import type {
  CreateBotInput,
  CreateBotTokenInput,
  CreateCommandInput,
  InvokeCommandInput,
  RespondInteractionInput,
  UpdateBotInput,
} from "@7chat/validation";
import { Prisma } from "@prisma/client";
import { AccessService } from "../access/access.service";
import { API_ENV } from "../env";
import { MessagesService } from "../messages/messages.service";
import { ModerationService } from "../moderation/moderation.service";
import { PasswordService } from "../auth/password.service";
import { generateSessionToken, hashSessionToken } from "../auth/session-token";
import { PrismaService } from "../prisma/prisma.service";
import { throwIfRedisRateLimitUnavailable } from "../redis/rate-limit";
import { RedisService } from "../redis/redis.service";

const MAX_BOTS = 20;
const MAX_LIVE_TOKENS = 5;
const MAX_COMMANDS = 25;
const INTERACTION_TTL_MS = 15 * 60 * 1000;

type BotWithUser = Prisma.BotGetPayload<{ include: { user: true } }>;

@Injectable()
export class BotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly access: AccessService,
    private readonly moderation: ModerationService,
    private readonly messages: MessagesService,
    private readonly redis: RedisService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async list(ownerId: string): Promise<{ bots: BotSummary[] }> {
    await this.assertPerson(ownerId);
    const bots = await this.prisma.bot.findMany({
      where: { ownerId },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    });
    return { bots: bots.map(presentBot) };
  }

  async get(ownerId: string, botId: string): Promise<BotDetail> {
    const bot = await this.requireOwned(ownerId, botId);
    const [tokens, commands] = await Promise.all([
      this.prisma.botToken.findMany({ where: { botId }, orderBy: { createdAt: "desc" }, take: 20 }),
      this.prisma.slashCommand.findMany({ where: { botId }, orderBy: { name: "asc" } }),
    ]);
    return {
      ...presentBot(bot),
      tokens: tokens.map(presentToken),
      commands: commands.map((command) => presentCommand(command)),
    };
  }

  async create(ownerId: string, input: CreateBotInput): Promise<BotSummary> {
    await this.assertPerson(ownerId);
    const owned = await this.prisma.bot.count({ where: { ownerId } });
    if (owned >= MAX_BOTS) throw new BadRequestException("You can own up to 20 bots");
    const passwordHash = await this.passwords.hash(`${randomBytes(24).toString("base64url")}a1`);
    const email = `bot-${randomBytes(9).toString("hex")}@bots.invalid`;
    try {
      const bot = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            username: input.username,
            displayName: input.name,
            passwordHash,
            bot: true,
          },
        });
        return tx.bot.create({
          data: {
            ownerId,
            userId: user.id,
            description: input.description ?? "",
          },
          include: { user: true },
        });
      });
      return presentBot(bot);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("That username is taken");
      }
      throw error;
    }
  }

  async update(ownerId: string, botId: string, input: UpdateBotInput): Promise<BotSummary> {
    const bot = await this.requireOwned(ownerId, botId);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.name) {
        await tx.user.update({ where: { id: bot.userId }, data: { displayName: input.name } });
      }
      return tx.bot.update({
        where: { id: botId },
        data: { description: input.description },
        include: { user: true },
      });
    });
    return presentBot(updated);
  }

  async remove(ownerId: string, botId: string): Promise<{ ok: true }> {
    const bot = await this.requireOwned(ownerId, botId);
    await this.prisma.user.delete({ where: { id: bot.userId } });
    return { ok: true };
  }

  async createToken(ownerId: string, botId: string, input: CreateBotTokenInput): Promise<CreatedBotToken> {
    await this.requireOwned(ownerId, botId);
    const live = await this.prisma.botToken.count({ where: { botId, revokedAt: null } });
    if (live >= MAX_LIVE_TOKENS) {
      throw new BadRequestException("Revoke a token before creating another. A bot can have 5 live tokens.");
    }
    const token = generateSessionToken();
    const row = await this.prisma.botToken.create({
      data: {
        botId,
        tokenHash: hashSessionToken(token),
        label: input.label ?? "default",
      },
    });
    return { ...presentToken(row), token };
  }

  async revokeToken(ownerId: string, botId: string, tokenId: string): Promise<{ ok: true }> {
    await this.requireOwned(ownerId, botId);
    const row = await this.prisma.botToken.findFirst({ where: { id: tokenId, botId } });
    if (!row) throw new NotFoundException("Token not found");
    if (!row.revokedAt) {
      await this.prisma.botToken.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
    }
    return { ok: true };
  }

  async listCommands(ownerId: string, botId: string): Promise<{ commands: SlashCommandView[] }> {
    await this.requireOwned(ownerId, botId);
    const commands = await this.prisma.slashCommand.findMany({ where: { botId }, orderBy: { name: "asc" } });
    return { commands: commands.map((command) => presentCommand(command)) };
  }

  async createCommand(ownerId: string, botId: string, input: CreateCommandInput): Promise<SlashCommandView> {
    await this.requireOwned(ownerId, botId);
    const count = await this.prisma.slashCommand.count({ where: { botId } });
    if (count >= MAX_COMMANDS) throw new BadRequestException("A bot can register 25 commands");
    try {
      const command = await this.prisma.slashCommand.create({
        data: { botId, name: input.name, description: input.description },
      });
      return presentCommand(command);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("That command name is already registered on this bot");
      }
      throw error;
    }
  }

  async deleteCommand(ownerId: string, botId: string, commandId: string): Promise<{ ok: true }> {
    await this.requireOwned(ownerId, botId);
    const command = await this.prisma.slashCommand.findFirst({ where: { id: commandId, botId } });
    if (!command) throw new NotFoundException("Command not found");
    await this.prisma.slashCommand.delete({ where: { id: command.id } });
    return { ok: true };
  }

  async install(actorId: string, communityId: string, botId: string): Promise<BotInstallView> {
    await this.assertPerson(actorId);
    await this.access.assertCommunity(actorId, communityId, Permission.ManageCommunity);
    const bot = await this.prisma.bot.findUnique({ where: { id: botId }, include: { user: true } });
    if (!bot) throw new NotFoundException("Bot not found");
    await this.moderation.assertCanJoin(bot.userId, communityId);
    const existing = await this.prisma.botInstall.findUnique({
      where: { communityId_botId: { communityId, botId } },
    });
    if (existing) throw new ConflictException("That bot is already installed");
    const installed = await this.prisma.$transaction(async (tx) => {
      await tx.communityMember.upsert({
        where: { communityId_userId: { communityId, userId: bot.userId } },
        create: { communityId, userId: bot.userId },
        update: {},
      });
      return tx.botInstall.create({
        data: { communityId, botId, installedById: actorId },
      });
    });
    return {
      botId: bot.id,
      username: bot.user.username,
      displayName: bot.user.displayName,
      description: bot.description,
      installedAt: installed.createdAt.toISOString(),
    };
  }

  async uninstall(actorId: string, communityId: string, botId: string): Promise<{ ok: true }> {
    await this.assertPerson(actorId);
    await this.access.assertCommunity(actorId, communityId, Permission.ManageCommunity);
    const install = await this.prisma.botInstall.findUnique({
      where: { communityId_botId: { communityId, botId } },
      include: { bot: true },
    });
    if (!install) throw new NotFoundException("Bot is not installed");
    await this.prisma.$transaction([
      this.prisma.botInstall.delete({ where: { communityId_botId: { communityId, botId } } }),
      this.prisma.roleAssignment.deleteMany({ where: { communityId, userId: install.bot.userId } }),
      this.prisma.communityMember.deleteMany({ where: { communityId, userId: install.bot.userId } }),
    ]);
    return { ok: true };
  }

  async listInstalled(userId: string, communityId: string): Promise<{ bots: BotInstallView[] }> {
    await this.access.loadCommunity(userId, communityId);
    const rows = await this.prisma.botInstall.findMany({
      where: { communityId },
      include: { bot: { include: { user: true } } },
      orderBy: { createdAt: "asc" },
    });
    return {
      bots: rows.map((row) => ({
        botId: row.botId,
        username: row.bot.user.username,
        displayName: row.bot.user.displayName,
        description: row.bot.description,
        installedAt: row.createdAt.toISOString(),
      })),
    };
  }

  async listCommunityCommands(userId: string, communityId: string): Promise<{ commands: SlashCommandView[] }> {
    await this.access.loadCommunity(userId, communityId);
    const rows = await this.prisma.botInstall.findMany({
      where: { communityId },
      include: { bot: { include: { user: true, commands: { orderBy: { name: "asc" } } } } },
      orderBy: { createdAt: "asc" },
    });
    const commands = rows.flatMap((row) =>
      row.bot.commands.map((command) =>
        presentCommand(command, { username: row.bot.user.username, name: row.bot.user.displayName }),
      ),
    );
    return { commands };
  }

  async invoke(userId: string, conversationId: string, input: InvokeCommandInput): Promise<CommandInteractionView> {
    await this.assertPerson(userId);
    const limit = await this.redis.hit(
      `slash:${userId}`,
      this.env.MESSAGE_RATE_LIMIT_MAX,
      this.env.MESSAGE_RATE_LIMIT_WINDOW_SECONDS,
    );
    throwIfRedisRateLimitUnavailable(limit);
    if (!limit.allowed) {
      throw new HttpException("You are sending commands too quickly", HttpStatus.TOO_MANY_REQUESTS);
    }
    const access = await this.access.assertConversation(userId, conversationId, "write");
    if (access.kind !== "channel" || access.channelType !== "text" || !access.communityId || !access.channelId) {
      throw new BadRequestException("Slash commands run in text channels");
    }
    const argument = input.argument?.trim() ?? "";
    await this.moderation.assertCanSend(userId, access, argument || input.name);
    const installs = await this.prisma.botInstall.findMany({
      where: { communityId: access.communityId },
      select: { botId: true },
    });
    const botIds = installs.map((row) => row.botId).filter((id) => !input.botId || id === input.botId);
    const commands = await this.prisma.slashCommand.findMany({
      where: { name: input.name, botId: { in: botIds } },
      include: { bot: { include: { user: true } } },
    });
    if (commands.length === 0) throw new NotFoundException("Command not found");
    if (commands.length > 1) {
      throw new ConflictException("More than one installed bot uses that command. Pass botId.");
    }
    const command = commands[0];
    if (!command) throw new NotFoundException("Command not found");
    const invoker = await this.prisma.user.findUnique({ where: { id: userId }, select: { username: true } });
    const created = await this.prisma.commandInteraction.create({
      data: {
        commandId: command.id,
        botId: command.botId,
        communityId: access.communityId,
        channelId: access.channelId,
        conversationId,
        invokerId: userId,
        argument,
      },
    });
    return presentInteraction(created, command.name, invoker?.username ?? "");
  }

  async poll(userId: string): Promise<{ interactions: CommandInteractionView[] }> {
    const bot = await this.requireBotAccount(userId);
    const limit = await this.redis.hit(
      `slashpoll:${bot.id}`,
      this.env.MESSAGE_RATE_LIMIT_MAX,
      this.env.MESSAGE_RATE_LIMIT_WINDOW_SECONDS,
    );
    throwIfRedisRateLimitUnavailable(limit);
    if (!limit.allowed) {
      throw new HttpException("You are reading commands too quickly", HttpStatus.TOO_MANY_REQUESTS);
    }
    await this.expirePending(bot.id);
    const rows = await this.prisma.commandInteraction.findMany({
      where: { botId: bot.id, status: "pending" },
      include: { command: true, invoker: { select: { username: true } } },
      orderBy: { createdAt: "asc" },
      take: 25,
    });
    return {
      interactions: rows.map((row) => presentInteraction(row, row.command.name, row.invoker.username)),
    };
  }

  async commandsForBot(userId: string): Promise<{ commands: SlashCommandView[] }> {
    const bot = await this.requireBotAccount(userId);
    const commands = await this.prisma.slashCommand.findMany({ where: { botId: bot.id }, orderBy: { name: "asc" } });
    return { commands: commands.map((command) => presentCommand(command)) };
  }

  async respond(userId: string, interactionId: string, input: RespondInteractionInput): Promise<{ message: MessageView }> {
    const bot = await this.requireBotAccount(userId);
    const row = await this.prisma.commandInteraction.findFirst({ where: { id: interactionId, botId: bot.id } });
    if (!row) throw new NotFoundException("Command not found");
    if (row.status === "responded") throw new ConflictException("That command was already answered");
    if (row.status === "expired" || row.createdAt.getTime() < Date.now() - INTERACTION_TTL_MS) {
      if (row.status === "pending") {
        await this.prisma.commandInteraction.update({ where: { id: row.id }, data: { status: "expired" } });
      }
      throw new ConflictException("That command expired");
    }
    const message = await this.messages.create(bot.userId, row.conversationId, { content: input.content });
    await this.prisma.commandInteraction.update({
      where: { id: row.id },
      data: { status: "responded", respondedAt: new Date(), responseMessageId: message.id },
    });
    return { message };
  }

  private async expirePending(botId: string): Promise<void> {
    await this.prisma.commandInteraction.updateMany({
      where: { botId, status: "pending", createdAt: { lt: new Date(Date.now() - INTERACTION_TTL_MS) } },
      data: { status: "expired" },
    });
  }

  private async assertPerson(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { bot: true } });
    if (!user || user.bot) throw new ForbiddenException("Bot accounts cannot call this route");
  }

  private async requireOwned(ownerId: string, botId: string): Promise<BotWithUser> {
    await this.assertPerson(ownerId);
    const bot = await this.prisma.bot.findFirst({ where: { id: botId, ownerId }, include: { user: true } });
    if (!bot) throw new NotFoundException("Bot not found");
    return bot;
  }

  private async requireBotAccount(userId: string): Promise<BotWithUser> {
    const bot = await this.prisma.bot.findUnique({ where: { userId }, include: { user: true } });
    if (!bot?.user.bot) throw new ForbiddenException("A bot token is required");
    return bot;
  }
}

function presentBot(bot: BotWithUser): BotSummary {
  return {
    id: bot.id,
    userId: bot.userId,
    username: bot.user.username,
    displayName: bot.user.displayName,
    description: bot.description,
    createdAt: bot.createdAt.toISOString(),
  };
}

function presentToken(row: {
  id: string;
  label: string;
  createdAt: Date;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
}): BotTokenSummary {
  return {
    id: row.id,
    label: row.label,
    createdAt: row.createdAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  };
}

function presentCommand(
  command: { id: string; botId: string; name: string; description: string },
  bot?: { username: string; name: string },
): SlashCommandView {
  return {
    id: command.id,
    botId: command.botId,
    name: command.name,
    description: command.description,
    ...(bot ? { botUsername: bot.username, botName: bot.name } : {}),
  };
}

function presentInteraction(
  row: {
    id: string;
    commandId: string;
    botId: string;
    communityId: string;
    channelId: string;
    conversationId: string;
    invokerId: string;
    argument: string;
    createdAt: Date;
  },
  commandName: string,
  invokerUsername: string,
): CommandInteractionView {
  return {
    id: row.id,
    commandId: row.commandId,
    commandName,
    botId: row.botId,
    communityId: row.communityId,
    channelId: row.channelId,
    conversationId: row.conversationId,
    invokerId: row.invokerId,
    invokerUsername,
    argument: row.argument,
    createdAt: row.createdAt.toISOString(),
  };
}
