import { HttpException, HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { SearchHit } from "@7chat/types";
import type { SearchQuery } from "@7chat/validation";
import { Prisma } from "@prisma/client";
import { AccessService } from "../access/access.service";
import { API_ENV } from "../env";
import { messageInclude, MessagePresenter } from "../messages/message-presenter";
import { PrismaService } from "../prisma/prisma.service";
import { throwIfRedisRateLimitUnavailable } from "../redis/rate-limit";
import { RedisService } from "../redis/redis.service";
import { locateConversations } from "./locations";

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly presenter: MessagePresenter,
    private readonly redis: RedisService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async search(userId: string, query: SearchQuery): Promise<{ hits: SearchHit[] }> {
    const limit = await this.redis.hit(
      `search:${userId}`,
      this.env.SEARCH_RATE_LIMIT_MAX,
      this.env.SEARCH_RATE_LIMIT_WINDOW_SECONDS,
    );
    throwIfRedisRateLimitUnavailable(limit);
    if (!limit.allowed) {
      throw new HttpException(
        { message: "You are searching too quickly", error: "Too Many Requests" },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (query.communityId) await this.access.loadCommunity(userId, query.communityId);
    const ids = await this.access.readableConversationIds(userId, {
      communityId: query.communityId,
      includeChannels: query.scope !== "dm",
      includeDirect: query.scope !== "community" && !query.communityId,
    });
    if (ids.length === 0) return { hits: [] };
    const found = await this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT "id"
      FROM "Message"
      WHERE "deletedAt" IS NULL
        AND "conversationId" IN (${Prisma.join(ids)})
        AND "searchVector" @@ plainto_tsquery('english', ${query.q})
      ORDER BY "createdAt" DESC
      LIMIT ${query.limit}
    `);
    if (found.length === 0) return { hits: [] };
    const rows = await this.prisma.message.findMany({
      where: { id: { in: found.map((row) => row.id) }, deletedAt: null },
      include: messageInclude,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    const ordered = found.flatMap((row) => {
      const message = byId.get(row.id);
      return message ? [message] : [];
    });
    const views = await this.presenter.present(userId, ordered);
    const places = await locateConversations(
      this.prisma,
      views.map((view) => view.conversationId),
    );
    return {
      hits: views.flatMap((message) => {
        const place = places.get(message.conversationId);
        return place ? [{ message, ...place }] : [];
      }),
    };
  }
}
