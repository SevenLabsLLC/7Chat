import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { Response } from "express";
import type { AuthenticatedRequest } from "../auth/auth.guard";
import { API_ENV } from "../env";
import { throwIfRedisRateLimitUnavailable } from "../redis/rate-limit";
import { RedisService } from "../redis/redis.service";

@Injectable()
export class ModerationRateLimitGuard implements CanActivate {
  constructor(
    private readonly redis: RedisService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    return limit(
      context,
      this.redis,
      "mod",
      this.env.MODERATION_RATE_LIMIT_MAX,
      this.env.MODERATION_RATE_LIMIT_WINDOW_SECONDS,
      "Too many moderation actions",
    );
  }
}

@Injectable()
export class ReportRateLimitGuard implements CanActivate {
  constructor(
    private readonly redis: RedisService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    return limit(
      context,
      this.redis,
      "report",
      this.env.REPORT_RATE_LIMIT_MAX,
      this.env.REPORT_RATE_LIMIT_WINDOW_SECONDS,
      "Too many reports",
    );
  }
}

async function limit(
  context: ExecutionContext,
  redis: RedisService,
  prefix: string,
  max: number,
  windowSec: number,
  message: string,
): Promise<boolean> {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  const response = context.switchToHttp().getResponse<Response>();
  const userId = request.user?.id ?? "anonymous";
  const result = await redis.hit(`${prefix}:${userId}`, max, windowSec);
  response.setHeader("X-RateLimit-Limit", String(max));
  response.setHeader("X-RateLimit-Remaining", String(result.remaining));
  throwIfRedisRateLimitUnavailable(result);
  if (!result.allowed) {
    response.setHeader("Retry-After", String(windowSec));
    throw new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
  }
  return true;
}
