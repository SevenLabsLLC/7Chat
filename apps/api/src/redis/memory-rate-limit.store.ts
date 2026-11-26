export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** True when a required Redis counter could not be used. */
  unavailable?: boolean;
}

export class MemoryRateLimitStore {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  hit(key: string, limit: number, windowSec: number, now = Date.now()): RateLimitResult {
    const existing = this.hits.get(key);
    if (!existing || existing.resetAt <= now) {
      this.hits.set(key, { count: 1, resetAt: now + windowSec * 1000 });
      return { allowed: true, remaining: Math.max(0, limit - 1) };
    }
    existing.count += 1;
    return {
      allowed: existing.count <= limit,
      remaining: Math.max(0, limit - existing.count),
    };
  }
}
