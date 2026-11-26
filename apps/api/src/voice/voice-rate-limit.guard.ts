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
import { API_ENV } from "../env";
import { throwIfRedisRateLimitUnavailable } from "../redis/rate-limit";
import { RedisService } from "../redis/redis.service";
import type { AuthenticatedRequest } from "../auth/auth.guard";

@Injectable()
export class VoiceTokenRateLimitGuard implements CanActivate {
  constructor(
    private readonly redis: RedisService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const userId = request.user?.id ?? "anonymous";
    const result = await this.redis.hit(
      `voice:${userId}`,
      this.env.VOICE_TOKEN_RATE_LIMIT_MAX,
      this.env.VOICE_TOKEN_RATE_LIMIT_WINDOW_SECONDS,
    );
    response.setHeader("X-RateLimit-Limit", String(this.env.VOICE_TOKEN_RATE_LIMIT_MAX));
    response.setHeader("X-RateLimit-Remaining", String(result.remaining));
    throwIfRedisRateLimitUnavailable(result);
    if (!result.allowed) {
      response.setHeader("Retry-After", String(this.env.VOICE_TOKEN_RATE_LIMIT_WINDOW_SECONDS));
      throw new HttpException("Too many voice token requests", HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
