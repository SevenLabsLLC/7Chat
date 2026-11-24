import { ForbiddenException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Permission } from "@7chat/permissions";
import { describe, expect, it, vi } from "vitest";
import type { ExecutionContext } from "@nestjs/common";
import { PermissionsGuard } from "./permissions.guard";

function contextWith(permissions: bigint | undefined): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ permissions }),
    }),
  } as unknown as ExecutionContext;
}

describe("PermissionsGuard", () => {
  it("allows routes that do not declare permissions", () => {
    const reflector = { getAllAndOverride: vi.fn(() => undefined) } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(guard.canActivate(contextWith(undefined))).toBe(true);
  });

  it("denies a caller who lacks the server-side bits", () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => [Permission.ManageCommunity]),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(() => guard.canActivate(contextWith(0n))).toThrow(ForbiddenException);
  });

  it("allows a caller who holds the required bits", () => {
    const reflector = {
      getAllAndOverride: vi.fn(() => [Permission.ViewCommunity]),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(guard.canActivate(contextWith(Permission.ViewCommunity))).toBe(true);
  });
});
