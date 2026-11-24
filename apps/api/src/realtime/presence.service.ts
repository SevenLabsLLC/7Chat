import { Injectable } from "@nestjs/common";
import type { PresenceStatus } from "@7chat/types";
import { RedisService } from "../redis/redis.service";
import { displayedStatus, type PresenceRecord } from "./presence";

const CONNECTED_TTL_SEC = 90;
const GRACE_TTL_SEC = 25;

@Injectable()
export class PresenceService {
  constructor(private readonly redis: RedisService) {}

  async connect(userId: string, preference: PresenceStatus, customStatus: string | null): Promise<void> {
    const current = await this.read(userId);
    await this.write(
      userId,
      {
        preference,
        customStatus,
        connections: (current?.connections ?? 0) + 1,
        disconnectedAt: null,
      },
      CONNECTED_TTL_SEC,
    );
  }

  async disconnect(userId: string): Promise<void> {
    const current = await this.read(userId);
    if (!current) return;
    const connections = Math.max(0, current.connections - 1);
    await this.write(
      userId,
      {
        ...current,
        connections,
        disconnectedAt: connections === 0 ? Date.now() : null,
      },
      connections === 0 ? GRACE_TTL_SEC : CONNECTED_TTL_SEC,
    );
  }

  async touch(userId: string): Promise<void> {
    const current = await this.read(userId);
    if (!current || current.connections <= 0) return;
    await this.write(userId, current, CONNECTED_TTL_SEC);
  }

  async setPreference(userId: string, preference: PresenceStatus, customStatus: string | null): Promise<void> {
    const current = await this.read(userId);
    if (!current) return;
    await this.write(
      userId,
      { ...current, preference, customStatus },
      current.connections > 0 ? CONNECTED_TTL_SEC : GRACE_TTL_SEC,
    );
  }

  async read(userId: string): Promise<PresenceRecord | null> {
    const raw = await this.redis.get(this.key(userId));
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw) as PresenceRecord;
      if (!parsed || typeof parsed.connections !== "number") return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async displayedFor(userIds: string[]): Promise<Map<string, PresenceStatus>> {
    const unique = [...new Set(userIds)];
    const entries = await Promise.all(
      unique.map(async (userId) => [userId, displayedStatus(await this.read(userId), Date.now())] as const),
    );
    return new Map(entries);
  }

  statusOf(record: PresenceRecord | null): PresenceStatus {
    return displayedStatus(record, Date.now());
  }

  private async write(userId: string, record: PresenceRecord, ttlSec: number): Promise<void> {
    await this.redis.set(this.key(userId), JSON.stringify(record), ttlSec);
  }

  private key(userId: string): string {
    return `presence:${userId}`;
  }
}
