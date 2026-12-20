import { Inject, Injectable } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { User } from "@prisma/client";
import { API_ENV } from "../env";
import { PrismaService } from "../prisma/prisma.service";
import { SocketSessionRegistry } from "../realtime/socket-session.registry";
import { generateSessionToken, hashSessionToken } from "./session-token";

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface CreatedSession {
  sessionToken: string;
  expiresAt: string;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sockets: SocketSessionRegistry,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async create(userId: string, meta: SessionMeta): Promise<CreatedSession> {
    const sessionToken = generateSessionToken();
    const expiresAt = new Date(Date.now() + this.env.SESSION_TTL_SECONDS * 1000);
    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: hashSessionToken(sessionToken),
        expiresAt,
        userAgent: meta.userAgent?.slice(0, 256),
        ipAddress: meta.ipAddress?.slice(0, 64),
      },
    });
    return { sessionToken, expiresAt: expiresAt.toISOString() };
  }

  async revoke(token: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { tokenHash: hashSessionToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    this.sockets.disconnectToken(token);
  }

  async revokeAllForUser(userId: string): Promise<number> {
    const result = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    this.sockets.disconnectUser(userId);
    return result.count;
  }

  async resolve(token: string): Promise<User | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { user: true },
    });
    if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
      return null;
    }
    return session.user;
  }
}
