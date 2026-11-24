import { Controller, Get, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { HealthReport } from "@7chat/types";
import type { Response } from "express";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../redis/redis.service";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Get()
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
}
