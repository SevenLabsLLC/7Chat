import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from "@nestjs/common";
import type { ApiEnv } from "@7chat/config";
import type { Request, Response } from "express";
import { API_ENV } from "../env";
import { throwIfRedisRateLimitUnavailable } from "../redis/rate-limit";
import { RedisService } from "../redis/redis.service";

@Injectable()
export class WebhookRateLimitGuard implements CanActivate {
  constructor(
    private readonly redis: RedisService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const webhookId = typeof request.params.id === "string" ? request.params.id : "unknown";
    const result = await this.redis.hit(
      `webhook:${webhookId}`,
      this.env.WEBHOOK_RATE_LIMIT_MAX,
      this.env.WEBHOOK_RATE_LIMIT_WINDOW_SECONDS,
    );
    response.setHeader("X-RateLimit-Limit", String(this.env.WEBHOOK_RATE_LIMIT_MAX));
    response.setHeader("X-RateLimit-Remaining", String(result.remaining));
    throwIfRedisRateLimitUnavailable(result);
    if (!result.allowed) {
      response.setHeader("Retry-After", String(this.env.WEBHOOK_RATE_LIMIT_WINDOW_SECONDS));
      throw new HttpException("This webhook is receiving posts too quickly", HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
