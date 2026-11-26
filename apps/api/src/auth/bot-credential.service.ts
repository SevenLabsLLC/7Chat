import { Injectable } from "@nestjs/common";
import type { User } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { hashSessionToken } from "./session-token";

export interface ResolvedBot {
  user: User;
  botId: string;
}

@Injectable()
export class BotCredentialService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(token: string): Promise<ResolvedBot | null> {
    const row = await this.prisma.botToken.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { bot: { include: { user: true } } },
    });
    if (!row || row.revokedAt || !row.bot.user.bot) return null;
    await this.prisma.botToken.update({
      where: { id: row.id },
      data: { lastUsedAt: new Date() },
    });
    return { user: row.bot.user, botId: row.botId };
  }
}
