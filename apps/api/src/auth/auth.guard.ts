import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Inject } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { PublicUser } from "@7chat/types";
import type { Request } from "express";
import { API_ENV } from "../env";
import { toPublicUser } from "../common/public-user";
import { BotCredentialService } from "./bot-credential.service";
import { readBotToken, readSessionToken } from "./cookies";
import { SessionService } from "./session.service";

export interface AuthenticatedRequest extends Request {
  user?: PublicUser;
  /**
   * Global permission bits. Milestone 2 leaves this at 0.
   * Community and channel routes resolve roles in AccessService instead.
   * Clients cannot set it.
   */
  permissions?: bigint;
  sessionToken?: string;
  /** Set when the caller authenticated with a bot token. */
  botId?: string | null;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    private readonly botCredentials: BotCredentialService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const botToken = readBotToken(request);
    if (botToken) {
      const resolved = await this.botCredentials.resolve(botToken);
      if (!resolved) throw new UnauthorizedException("Authentication required");
      request.user = toPublicUser(resolved.user);
      request.permissions = 0n;
      request.botId = resolved.botId;
      request.sessionToken = undefined;
      return true;
    }

    const token = readSessionToken(request, this.env.SESSION_COOKIE_NAME);
    if (!token) throw new UnauthorizedException("Authentication required");

    const user = await this.sessions.resolve(token);
    if (!user) throw new UnauthorizedException("Authentication required");

    request.user = toPublicUser(user);
    request.permissions = 0n;
    request.botId = null;
    request.sessionToken = token;
    return true;
  }
}
