import { BadRequestException } from "@nestjs/common";

export type MediaOwner = "users" | "communities";
export type MediaKind = "avatar" | "banner" | "icon";

const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const SAFE_VARIANT = /^[a-z0-9]+$/;

export function assertMediaId(id: string): void {
  if (!SAFE_ID.test(id)) throw new BadRequestException("Invalid id");
}

export function mediaPath(owner: MediaOwner, id: string, kind: MediaKind): string {
  assertMediaId(id);
  return `/api/v1/media/${owner}/${id}/${kind}`;
}

export function isStoredMediaUrl(
  url: string | null | undefined,
  owner: MediaOwner,
  id: string,
  kind: MediaKind,
): boolean {
  if (!url || !SAFE_ID.test(id)) return false;
  const path = `/api/v1/media/${owner}/${id}/${kind}`;
  return url === path || url.startsWith(`${path}?`);
}

export function variantKey(owner: MediaOwner, id: string, kind: MediaKind, name: string): string {
  assertMediaId(id);
  if (!SAFE_VARIANT.test(name)) throw new BadRequestException("Invalid image variant");
  return `media/${owner}/${id}/${kind}/${name}.webp`;
}

export function manifestKey(owner: MediaOwner, id: string, kind: MediaKind): string {
  assertMediaId(id);
  return `media/${owner}/${id}/${kind}/manifest.json`;
}
