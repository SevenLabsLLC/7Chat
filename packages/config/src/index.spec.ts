import { describe, expect, it } from "vitest";
import { parseApiEnv, parseCorsOrigins, parseStaffEmails, resolveCookieSecure, resolveSwaggerEnabled } from "./index";

describe("parseApiEnv", () => {
  it("requires a database url and applies defaults", () => {
    const env = parseApiEnv({ DATABASE_URL: "postgresql://7chat:7chat@localhost:5432/7chat" });
    expect(env.NODE_ENV).toBe("development");
    expect(env.API_PORT).toBe(3001);
    expect(env.SESSION_COOKIE_NAME).toBe("7chat_session");
    expect(env.ARGON2_MEMORY_KIB).toBe(19456);
    expect(env.TRUST_PROXY).toBe(false);
    expect(env.LIVEKIT_URL).toBe("ws://127.0.0.1:7880");
    expect(env.LIVEKIT_API_SECRET).toBe("");
    expect(env.VOICE_TOKEN_RATE_LIMIT_MAX).toBe(30);
    expect(env.WEBHOOK_RATE_LIMIT_MAX).toBe(30);
    expect(env.WEBHOOK_RATE_LIMIT_WINDOW_SECONDS).toBe(60);
    expect(env.RATE_LIMIT_REQUIRE_REDIS).toBe(false);
    expect(env.PUBLIC_APP_URL).toBe("http://localhost:5173");
    expect(env.STAFF_EMAILS).toBe("");
    expect(env.SMTP_URL).toBeUndefined();
  });

  it("rejects a missing database url", () => {
    expect(() => parseApiEnv({})).toThrow(/DATABASE_URL/);
  });

  it("parses numeric and boolean overrides", () => {
    const env = parseApiEnv({
      DATABASE_URL: "postgresql://localhost/7chat",
      API_PORT: "4000",
      TRUST_PROXY: "true",
      COOKIE_SECURE: "false",
      ENABLE_SWAGGER: "false",
      RATE_LIMIT_REQUIRE_REDIS: "true",
    });
    expect(env.API_PORT).toBe(4000);
    expect(env.TRUST_PROXY).toBe(true);
    expect(env.RATE_LIMIT_REQUIRE_REDIS).toBe(true);
    expect(resolveCookieSecure(env)).toBe(false);
    expect(resolveSwaggerEnabled(env)).toBe(false);
  });
});

describe("cookie and swagger flags", () => {
  it("treats COOKIE_SECURE=auto as secure only in production", () => {
    expect(resolveCookieSecure({ COOKIE_SECURE: "auto", NODE_ENV: "development" })).toBe(false);
    expect(resolveCookieSecure({ COOKIE_SECURE: "auto", NODE_ENV: "test" })).toBe(false);
    expect(resolveCookieSecure({ COOKIE_SECURE: "auto", NODE_ENV: "production" })).toBe(true);
  });

  it("splits staff emails and ignores blanks", () => {
    expect(parseStaffEmails(" Ada@Example.com, ,bob@example.com ")).toEqual([
      "ada@example.com",
      "bob@example.com",
    ]);
  });

  it("splits the CORS allowlist", () => {
    expect(parseCorsOrigins("http://localhost:5173, https://chat.example")).toEqual([
      "http://localhost:5173",
      "https://chat.example",
    ]);
  });
});
