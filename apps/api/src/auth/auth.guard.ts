import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Inject } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { PublicUser } from "@7chat/types";
import type { Request } from "express";
import { API_ENV } from "../env";
import { toPublicUser } from "../common/public-user";
import { readSessionToken } from "./cookies";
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
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly sessions: SessionService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readSessionToken(request, this.env.SESSION_COOKIE_NAME);
    if (!token) throw new UnauthorizedException("Authentication required");

    const user = await this.sessions.resolve(token);
    if (!user) throw new UnauthorizedException("Authentication required");

    request.user = toPublicUser(user);
    request.permissions = 0n;
    request.sessionToken = token;
    return true;
  }
}
