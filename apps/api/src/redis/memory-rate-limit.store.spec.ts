import { describe, expect, it } from "vitest";
import { MemoryRateLimitStore } from "./memory-rate-limit.store";

describe("MemoryRateLimitStore", () => {
  it("allows requests inside the window and blocks the next one", () => {
    const store = new MemoryRateLimitStore();
    expect(store.hit("auth:1", 2, 60, 1_000).allowed).toBe(true);
    expect(store.hit("auth:1", 2, 60, 1_100).allowed).toBe(true);
    expect(store.hit("auth:1", 2, 60, 1_200)).toEqual({ allowed: false, remaining: 0 });
  });

  it("resets after the window", () => {
    const store = new MemoryRateLimitStore();
    store.hit("auth:1", 1, 10, 0);
    expect(store.hit("auth:1", 1, 10, 10_000).allowed).toBe(true);
  });
});
