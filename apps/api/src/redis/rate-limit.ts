import { HttpException, HttpStatus } from "@nestjs/common";
import type { RateLimitResult } from "./memory-rate-limit.store";

/** Fail closed when a deployment requires a shared counter and Redis is down. */
export function rateLimitWhenRedisDown(requireRedis: boolean): RateLimitResult | null {
  if (!requireRedis) return null;
  return { allowed: false, remaining: 0, unavailable: true };
}

export function throwIfRedisRateLimitUnavailable(result: RateLimitResult): void {
  if (!result.unavailable) return;
  throw new HttpException(
    "Rate limits are unavailable because Redis is down",
    HttpStatus.SERVICE_UNAVAILABLE,
  );
}
