import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import Redis from "ioredis";
import { API_ENV } from "../env";
import { MemoryRateLimitStore, type RateLimitResult } from "./memory-rate-limit.store";

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private readonly memory = new MemoryRateLimitStore();
  private connected = false;

  constructor(@Inject(API_ENV) private readonly env: ApiEnv) {
    this.client = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    this.client.on("error", () => {
      this.connected = false;
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
      await this.client.ping();
      this.connected = true;
    } catch {
      this.connected = false;
      this.logger.warn("Redis is unavailable. Auth rate limits are process-local until Redis returns.");
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === "ready" || this.client.status === "connect") {
      await this.client.quit();
      return;
    }
    this.client.disconnect();
  }

  isConnected(): boolean {
    return this.connected;
  }

  async ping(): Promise<boolean> {
    if (!this.connected) return false;
    try {
      const result = await this.client.ping();
      return result === "PONG";
    } catch {
      this.connected = false;
      return false;
    }
  }

  async hit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
    if (!this.connected) return this.memory.hit(key, limit, windowSec);
    const redisKey = `rl:${key}`;
    try {
      const count = await this.client.incr(redisKey);
      if (count === 1) {
        await this.client.expire(redisKey, windowSec);
      } else {
        const ttl = await this.client.ttl(redisKey);
        if (ttl < 0) await this.client.expire(redisKey, windowSec);
      }
      return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
    } catch {
      this.connected = false;
      this.logger.warn("Redis rate-limit command failed. Falling back to process-local limits.");
      return this.memory.hit(key, limit, windowSec);
    }
  }
}
