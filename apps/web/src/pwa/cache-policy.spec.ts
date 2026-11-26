import { describe, expect, it } from "vitest";
import { cacheDecision } from "./cache-policy";

describe("cacheDecision", () => {
  it("never stores API, socket, or service-worker update requests", () => {
    expect(cacheDecision("/api/v1/health", "GET")).toBe("network-only");
    expect(cacheDecision("/api/v1/messages", "POST")).toBe("network-only");
    expect(cacheDecision("/socket.io/", "GET")).toBe("network-only");
    expect(cacheDecision("/sw.js", "GET")).toBe("network-only");
    expect(cacheDecision("/shell-manifest.json", "GET")).toBe("network-only");
  });

  it("reuses hashed assets and the mark", () => {
    expect(cacheDecision("/assets/index-abc123.js", "GET")).toBe("cache-first");
    expect(cacheDecision("/favicon.svg", "GET")).toBe("cache-first");
    expect(cacheDecision("/icon-512.png", "GET")).toBe("cache-first");
    expect(cacheDecision("/manifest.webmanifest", "GET")).toBe("cache-first");
  });

  it("treats navigations as the cached shell", () => {
    expect(cacheDecision("/", "GET")).toBe("network-first-shell");
    expect(cacheDecision("/sign-in", "GET")).toBe("network-first-shell");
    expect(cacheDecision("/c/community/channels/text", "GET")).toBe("network-first-shell");
  });
});
