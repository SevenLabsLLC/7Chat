import { describe, expect, it } from "vitest";
import {
  ALL_PERMISSIONS,
  Permission,
  resolveChannelPermissions,
  type ChannelOverrideGrant,
  type RoleGrant,
} from "./index";

const everyone: RoleGrant = {
  id: "everyone",
  allow: Permission.ViewCommunity | Permission.ViewChannel | Permission.SendMessages,
  deny: 0n,
  position: 0,
  isDefault: true,
};

const member = "user-1";

function resolve(roles: RoleGrant[], overrides: ChannelOverrideGrant[] = [], isOwner = false) {
  return resolveChannelPermissions({ isOwner, userId: member, roles, overrides });
}

describe("resolveChannelPermissions", () => {
  it("gives the owner every permission", () => {
    expect(resolve([everyone], [], true)).toBe(ALL_PERMISSIONS);
  });

  it("hides a private channel from a member who only has the default role", () => {
    const overrides: ChannelOverrideGrant[] = [
      {
        targetType: "role",
        targetId: everyone.id,
        allow: 0n,
        deny: Permission.ViewChannel | Permission.SendMessages,
      },
    ];
    const bits = resolve([everyone], overrides);
    expect(bits & Permission.ViewChannel).toBe(0n);
    expect(bits & Permission.SendMessages).toBe(0n);
    expect(bits & Permission.ManageRoles).toBe(0n);
  });

  it("lets a role override re-open a private channel and a member override remove send", () => {
    const insiders: RoleGrant = {
      id: "insiders",
      allow: Permission.ViewChannel | Permission.SendMessages,
      deny: 0n,
      position: 1,
      isDefault: false,
    };
    const overrides: ChannelOverrideGrant[] = [
      {
        targetType: "role",
        targetId: everyone.id,
        allow: 0n,
        deny: Permission.ViewChannel | Permission.SendMessages,
      },
      {
        targetType: "role",
        targetId: insiders.id,
        allow: Permission.ViewChannel | Permission.SendMessages,
        deny: 0n,
      },
      {
        targetType: "member",
        targetId: member,
        allow: 0n,
        deny: Permission.SendMessages,
      },
    ];
    const bits = resolve([everyone, insiders], overrides);
    expect(bits & Permission.ViewChannel).toBe(Permission.ViewChannel);
    expect(bits & Permission.SendMessages).toBe(0n);
  });

  it("applies an explicit deny on a role", () => {
    const muted: RoleGrant = {
      id: "muted",
      allow: 0n,
      deny: Permission.SendMessages,
      position: 2,
      isDefault: false,
    };
    const bits = resolve([everyone, muted]);
    expect(bits & Permission.ViewChannel).toBe(Permission.ViewChannel);
    expect(bits & Permission.SendMessages).toBe(0n);
  });
});
