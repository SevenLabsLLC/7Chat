import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import type { AuthenticatedRequest } from "./auth.guard";

/** Bot tokens use the same guard as sessions, then this one refuses account and management routes. */
@Injectable()
export class UserOnlyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (request.user?.bot || request.botId) {
      throw new ForbiddenException("Bot accounts cannot call this route");
    }
    return true;
  }
}
