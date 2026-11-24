/**
 * Server-side permission bits for future community roles.
 * Milestone 1 assigns no community permissions. Administrator is a bypass bit
 * for later role data; clients never supply these values.
 */
export const Permission = {
  ViewCommunity: 1n << 0n,
  SendMessages: 1n << 1n,
  ManageChannels: 1n << 2n,
  ManageCommunity: 1n << 3n,
  ManageRoles: 1n << 4n,
  ModerateMembers: 1n << 5n,
  Administrator: 1n << 6n,
} as const;

export type PermissionName = keyof typeof Permission;

export function permissionsFromNames(names: readonly PermissionName[]): bigint {
  return names.reduce((granted, name) => granted | Permission[name], 0n);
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
