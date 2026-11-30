import { describe, expect, it } from "vitest";
import type { ApiEnv } from "@7chat/config";
import { sessionCookieOptions, oidcTransactionCookieOptions } from "./cookies";

function env(overrides: Partial<ApiEnv> = {}): ApiEnv {
  return {
    NODE_ENV: "development",
    API_HOST: "0.0.0.0",
    API_PORT: 3001,
    DATABASE_URL: "postgresql://localhost/7chat",
    REDIS_URL: "redis://127.0.0.1:6379",
    CORS_ORIGINS: "http://localhost:5173",
    SESSION_COOKIE_NAME: "7chat_session",
    SESSION_TTL_SECONDS: 3600,
    COOKIE_SECURE: "auto",
    AUTH_RATE_LIMIT_MAX: 20,
    AUTH_RATE_LIMIT_WINDOW_SECONDS: 60,
    MESSAGE_RATE_LIMIT_MAX: 30,
    MESSAGE_RATE_LIMIT_WINDOW_SECONDS: 10,
    UPLOAD_RATE_LIMIT_MAX: 10,
    UPLOAD_RATE_LIMIT_WINDOW_SECONDS: 60,
    SEARCH_RATE_LIMIT_MAX: 20,
    SEARCH_RATE_LIMIT_WINDOW_SECONDS: 60,
    LIVEKIT_URL: "ws://127.0.0.1:7880",
    LIVEKIT_API_KEY: "",
    LIVEKIT_API_SECRET: "",
    LIVEKIT_TOKEN_TTL_SECONDS: 3600,
    VOICE_TOKEN_RATE_LIMIT_MAX: 30,
    VOICE_TOKEN_RATE_LIMIT_WINDOW_SECONDS: 60,
    MODERATION_RATE_LIMIT_MAX: 30,
    MODERATION_RATE_LIMIT_WINDOW_SECONDS: 60,
    REPORT_RATE_LIMIT_MAX: 10,
    REPORT_RATE_LIMIT_WINDOW_SECONDS: 60,
    WEBHOOK_RATE_LIMIT_MAX: 30,
    WEBHOOK_RATE_LIMIT_WINDOW_SECONDS: 60,
    RATE_LIMIT_REQUIRE_REDIS: false,
    ATTACHMENT_MAX_BYTES: 8 * 1024 * 1024,
    STORAGE_DRIVER: "local",
    UPLOAD_DIR: "data/uploads",
    S3_BUCKET: "",
    S3_REGION: "us-east-1",
    S3_ENDPOINT: "",
    S3_ACCESS_KEY_ID: "",
    S3_SECRET_ACCESS_KEY: "",
    S3_FORCE_PATH_STYLE: false,
    ARGON2_MEMORY_KIB: 19456,
    ARGON2_TIME_COST: 2,
    ARGON2_PARALLELISM: 1,
    TRUST_PROXY: false,
    ENABLE_SWAGGER: undefined,
    STAFF_EMAILS: "",
    PUBLIC_APP_URL: "http://localhost:5173",
    MAIL_FROM: "7Chat <noreply@localhost>",
    SMTP_URL: undefined,
    OIDC_ENABLED: false,
    OIDC_ISSUER: undefined,
    OIDC_CLIENT_ID: "7chat",
    OIDC_REDIRECT_URI: undefined,
    ...overrides,
  };
}

describe("session cookies", () => {
  it("is httpOnly and not Secure in local development", () => {
    const options = sessionCookieOptions(env());
    expect(options.httpOnly).toBe(true);
    expect(options.secure).toBe(false);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/");
  });

  it("sets Secure in production when COOKIE_SECURE is auto", () => {
    expect(sessionCookieOptions(env({ NODE_ENV: "production" })).secure).toBe(true);
  });

  it("keeps the OpenID Connect transaction on this host only", () => {
    const options = oidcTransactionCookieOptions(env());
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("lax");
    expect(options.path).toBe("/api/v1/auth/oidc");
    expect(options.secure).toBe(false);
    expect(options.maxAge).toBe(10 * 60 * 1000);
  });
});
