import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { PublicUser } from "@7chat/types";
import type { AuthenticatedRequest } from "./auth.guard";

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext): PublicUser => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.user) {
    throw new Error("CurrentUser used without AuthGuard");
  }
  return request.user;
});
