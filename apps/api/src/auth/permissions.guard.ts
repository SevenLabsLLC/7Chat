import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { checkPermission } from "@7chat/permissions";
import type { AuthenticatedRequest } from "./auth.guard";

export const PERMISSIONS_KEY = "required_permissions";

export const RequirePermissions = (...permissions: bigint[]) => SetMetadata(PERMISSIONS_KEY, permissions);

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<bigint[] | undefined>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const granted = request.permissions ?? 0n;
    const needed = required.reduce((bits, permission) => bits | permission, 0n);
    const result = checkPermission(granted, needed);
    if (!result.allowed) {
      throw new ForbiddenException("Missing required permission");
    }
    return true;
  }
}
