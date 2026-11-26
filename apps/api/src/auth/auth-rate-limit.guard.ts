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
export class AuthRateLimitGuard implements CanActivate {
  constructor(
    private readonly redis: RedisService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const result = await this.redis.hit(
      `auth:${ip}`,
      this.env.AUTH_RATE_LIMIT_MAX,
      this.env.AUTH_RATE_LIMIT_WINDOW_SECONDS,
    );
    response.setHeader("X-RateLimit-Limit", String(this.env.AUTH_RATE_LIMIT_MAX));
    response.setHeader("X-RateLimit-Remaining", String(result.remaining));
    throwIfRedisRateLimitUnavailable(result);
    if (!result.allowed) {
      response.setHeader("Retry-After", String(this.env.AUTH_RATE_LIMIT_WINDOW_SECONDS));
      throw new HttpException("Too many authentication attempts", HttpStatus.TOO_MANY_REQUESTS);
    }
    return true;
  }
}
