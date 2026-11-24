import type { PresenceStatus } from "@7chat/types";

export const PRESENCE_GRACE_MS = 20_000;

export interface PresenceRecord {
  preference: PresenceStatus;
  customStatus: string | null;
  connections: number;
  disconnectedAt: number | null;
}

/** Live status from a Redis record. A dropped socket keeps the previous status during the grace window. */
export function displayedStatus(record: PresenceRecord | null, now: number): PresenceStatus {
  if (!record) return "offline";
  if (record.preference === "offline") return "offline";
  if (record.connections > 0) return record.preference;
  if (record.disconnectedAt != null && now - record.disconnectedAt < PRESENCE_GRACE_MS) {
    return record.preference;
  }
  return "offline";
}
