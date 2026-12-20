export const SIDEBAR_COLLAPSED_KEY = "7chat-sidebar-collapsed";
export const MEMBERS_COLLAPSED_KEY = "7chat-members-collapsed";
export const REDUCED_MOTION_KEY = "7chat-reduced-motion";
export const COLLAPSED_CATEGORIES_KEY = "7chat-collapsed-categories";

export function readFlag(storage: Pick<Storage, "getItem"> | undefined, key: string): boolean {
  try {
    return storage?.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function writeFlag(storage: Pick<Storage, "setItem" | "removeItem"> | undefined, key: string, value: boolean): void {
  if (!storage) return;
  try {
    if (value) storage.setItem(key, "1");
    else storage.removeItem(key);
  } catch {
    // The preference still applies for this view.
  }
}

export function readCollapsedCategories(storage: Pick<Storage, "getItem"> | undefined, communityId: string): string[] {
  try {
    const raw = storage?.getItem(`${COLLAPSED_CATEGORIES_KEY}:${communityId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function writeCollapsedCategories(
  storage: Pick<Storage, "setItem"> | undefined,
  communityId: string,
  ids: string[],
): void {
  if (!storage) return;
  try {
    storage.setItem(`${COLLAPSED_CATEGORIES_KEY}:${communityId}`, JSON.stringify(ids));
  } catch {
    // Keep the collapsed set for this view.
  }
}

export function applyReducedMotion(root: { classList: { toggle(name: string, force?: boolean): void } }, enabled: boolean): void {
  root.classList.toggle("reduce-motion", enabled);
}

export function minutesToTime(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "";
  const clamped = Math.min(24 * 60, Math.max(0, Math.round(value)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function timeToMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0)) return null;
  return hours * 60 + minutes;
}
