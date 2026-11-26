import { Controller, Get, Header, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { HealthReport } from "@7chat/types";
import type { Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";
import { RequestMetrics } from "./request-metrics";

@ApiTags("health")
@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly requestMetrics: RequestMetrics,
  ) {}

  @Get("health")
  @ApiOperation({ summary: "Process and dependency health. Database down returns 503." })
  async health(@Res({ passthrough: true }) response: Response): Promise<HealthReport> {
    const [database, redis] = await Promise.all([this.prisma.ping(), this.redis.ping()]);
    const body: HealthReport = {
      status: database ? "ok" : "degraded",
      checks: {
        database: database ? "up" : "down",
        redis: redis ? "up" : "down",
      },
    };
    if (!database) response.status(503);
    return body;
  }

  @Get("metrics")
  @Header("Cache-Control", "no-store")
  @ApiOperation({
    summary:
      "Prometheus text for this process. Unauthenticated. Paths are not labels. The public edge returns 404 for this route.",
  })
  async metrics(@Res() response: Response): Promise<void> {
    const [database, redis] = await Promise.all([this.prisma.ping(), this.redis.ping()]);
    response
      .status(200)
      .type("text/plain; version=0.0.4; charset=utf-8")
      .setHeader("Cache-Control", "no-store")
      .send(
        this.requestMetrics.render({
          database,
          redis,
          residentBytes: process.memoryUsage().rss,
        }),
      );
  }
}
