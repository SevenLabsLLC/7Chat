import { HttpException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { rateLimitWhenRedisDown, throwIfRedisRateLimitUnavailable } from "./rate-limit";

describe("rateLimitWhenRedisDown", () => {
  it("keeps the process-local fallback when Redis is not required", () => {
    expect(rateLimitWhenRedisDown(false)).toBeNull();
  });

  it("refuses the action when a shared limit was required", () => {
    expect(rateLimitWhenRedisDown(true)).toEqual({ allowed: false, remaining: 0, unavailable: true });
  });

  it("throws 503 only for an unavailable counter", () => {
    expect(() => throwIfRedisRateLimitUnavailable({ allowed: true, remaining: 1 })).not.toThrow();
    expect(() => throwIfRedisRateLimitUnavailable({ allowed: false, remaining: 0 })).not.toThrow();
    try {
      throwIfRedisRateLimitUnavailable({ allowed: false, remaining: 0, unavailable: true });
      throw new Error("expected a 503");
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(503);
    }
  });
});
