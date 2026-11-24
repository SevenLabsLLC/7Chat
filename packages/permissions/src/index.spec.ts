import { describe, expect, it } from "vitest";
import {
  Permission,
  PermissionDeniedError,
  assertPermission,
  checkPermission,
  hasPermission,
  permissionsFromNames,
} from "./index";

describe("permission checks", () => {
  it("allows an empty requirement and exact grants", () => {
    expect(hasPermission(0n, 0n)).toBe(true);
    const granted = permissionsFromNames(["ViewCommunity", "SendMessages"]);
    expect(hasPermission(granted, Permission.SendMessages)).toBe(true);
    expect(hasPermission(granted, Permission.ViewCommunity | Permission.SendMessages)).toBe(true);
  });

  it("reports missing bits and throws when asserted", () => {
    const granted = Permission.ViewCommunity;
    const required = Permission.ViewCommunity | Permission.ModerateMembers;
    const result = checkPermission(granted, required);
    expect(result.allowed).toBe(false);
    expect(result.missing).toBe(Permission.ModerateMembers);
    expect(() => assertPermission(granted, required)).toThrow(PermissionDeniedError);
  });

  it("treats administrator as a bypass for other bits", () => {
    const required = Permission.ManageRoles | Permission.ModerateMembers;
    expect(hasPermission(Permission.Administrator, required)).toBe(true);
    expect(checkPermission(Permission.Administrator, required)).toEqual({
      allowed: true,
      missing: 0n,
    });
  });
});
