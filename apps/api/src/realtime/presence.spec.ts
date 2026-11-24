import { describe, expect, it } from "vitest";
import { displayedStatus, PRESENCE_GRACE_MS, type PresenceRecord } from "./presence";

const base: PresenceRecord = {
  preference: "online",
  customStatus: null,
  connections: 1,
  disconnectedAt: null,
};

describe("displayedStatus", () => {
  it("is offline with no socket record", () => {
    expect(displayedStatus(null, 1_000)).toBe("offline");
  });

  it("keeps the saved preference while a socket is connected, except an offline preference", () => {
    expect(displayedStatus({ ...base, preference: "dnd" }, 1_000)).toBe("dnd");
    expect(displayedStatus({ ...base, preference: "offline" }, 1_000)).toBe("offline");
  });

  it("holds the last status during the reconnect grace window", () => {
    const disconnected: PresenceRecord = { ...base, connections: 0, disconnectedAt: 5_000 };
    expect(displayedStatus(disconnected, 5_000 + PRESENCE_GRACE_MS - 1)).toBe("online");
    expect(displayedStatus(disconnected, 5_000 + PRESENCE_GRACE_MS)).toBe("offline");
  });
});
