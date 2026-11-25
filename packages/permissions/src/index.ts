/**
 * Server-side permission bits for community roles.
 * Clients send permission names. The API turns those names into bits
 * and never trusts a bitmask from the browser.
 */
export const Permission = {
  ViewCommunity: 1n << 0n,
  SendMessages: 1n << 1n,
  ManageChannels: 1n << 2n,
  ManageCommunity: 1n << 3n,
  ManageRoles: 1n << 4n,
  ModerateMembers: 1n << 5n,
  Administrator: 1n << 6n,
  ViewChannel: 1n << 7n,
  CreateInvite: 1n << 8n,
  /** Read the community audit log. This does not grant moderation actions. */
  ViewAuditLog: 1n << 9n,
} as const;

export type PermissionName = keyof typeof Permission;

export const permissionNames = Object.keys(Permission) as PermissionName[];

/** Bits applied to the default member role when a community is created. */
export const DEFAULT_MEMBER_PERMISSIONS =
  Permission.ViewCommunity | Permission.ViewChannel | Permission.SendMessages;

export const ALL_PERMISSIONS = permissionNames.reduce((bits, name) => bits | Permission[name], 0n);

export function permissionsFromNames(names: readonly PermissionName[]): bigint {
  return names.reduce((granted, name) => granted | Permission[name], 0n);
}

export function permissionNamesFromBits(bits: bigint): PermissionName[] {
  return permissionNames.filter((name) => (bits & Permission[name]) === Permission[name]);
}

export function hasPermission(granted: bigint, required: bigint): boolean {
  if (required === 0n) return true;
  if ((granted & Permission.Administrator) === Permission.Administrator) return true;
  return (granted & required) === required;
}

export interface PermissionCheck {
  allowed: boolean;
  missing: bigint;
}

export function checkPermission(granted: bigint, required: bigint): PermissionCheck {
  if (hasPermission(granted, required)) {
    return { allowed: true, missing: 0n };
  }
  return { allowed: false, missing: required & ~granted };
}

export class PermissionDeniedError extends Error {
  readonly missing: bigint;

  constructor(missing: bigint) {
    super("Missing required permission");
    this.name = "PermissionDeniedError";
    this.missing = missing;
  }
}

export function assertPermission(granted: bigint, required: bigint): void {
  const result = checkPermission(granted, required);
  if (!result.allowed) {
    throw new PermissionDeniedError(result.missing);
  }
}

export interface RoleGrant {
  id: string;
  allow: bigint;
  deny: bigint;
  position: number;
  isDefault: boolean;
}

export interface ChannelOverrideGrant {
  targetType: "role" | "member";
  targetId: string;
  allow: bigint;
  deny: bigint;
}

/**
 * Resolve the bits a member actually has in a channel.
 * Owner short-circuits. Otherwise: default role, then other roles (allow then deny),
 * then the default-role channel override, then other role overrides, then a member override.
 * Administrator at any stage expands to every bit.
 */
export function resolveChannelPermissions(input: {
  isOwner: boolean;
  userId: string;
  roles: readonly RoleGrant[];
  overrides: readonly ChannelOverrideGrant[];
}): bigint {
  if (input.isOwner) return ALL_PERMISSIONS;

  const defaults = input.roles.filter((role) => role.isDefault);
  const extras = input.roles
    .filter((role) => !role.isDefault)
    .slice()
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));

  let perms = 0n;
  for (const role of [...defaults, ...extras]) {
    perms = (perms | role.allow) & ~role.deny;
    if ((perms & Permission.Administrator) === Permission.Administrator) return ALL_PERMISSIONS;
  }

  const defaultIds = new Set(defaults.map((role) => role.id));
  for (const override of input.overrides) {
    if (override.targetType === "role" && defaultIds.has(override.targetId)) {
      perms = (perms & ~override.deny) | override.allow;
    }
  }

  const extraIds = new Set(extras.map((role) => role.id));
  let roleAllow = 0n;
  let roleDeny = 0n;
  for (const override of input.overrides) {
    if (override.targetType === "role" && extraIds.has(override.targetId)) {
      roleAllow |= override.allow;
      roleDeny |= override.deny;
    }
  }
  perms = (perms & ~roleDeny) | roleAllow;

  for (const override of input.overrides) {
    if (override.targetType === "member" && override.targetId === input.userId) {
      perms = (perms & ~override.deny) | override.allow;
    }
  }

  if ((perms & Permission.Administrator) === Permission.Administrator) return ALL_PERMISSIONS;
  return perms;
}
