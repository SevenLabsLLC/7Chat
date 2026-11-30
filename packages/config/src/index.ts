import { z } from "zod";

function intWithDefault(fallback: number) {
  return z.preprocess(
    (value) => (value === undefined || value === "" ? fallback : value),
    z.coerce.number().int().positive(),
  );
}

function stringWithDefault(fallback: string) {
  return z.preprocess(
    (value) => (value === undefined || value === "" ? fallback : value),
    z.string().min(1),
  );
}

const optionalString = z.preprocess(
  (value) => (value === undefined || value === "" ? undefined : value),
  z.string().min(1).optional(),
);

function localHttpHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

function absoluteUrl(value: string | undefined, path: (string | number)[], ctx: z.RefinementCtx): URL | null {
  if (!value) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: `${path.join(".")} is required when OIDC_ENABLED=true` });
    return null;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: `${path.join(".")} must be an absolute URL` });
    return null;
  }
  if (url.username || url.password) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: `${path.join(".")} must not include a username or password` });
    return null;
  }
  if (url.protocol === "http:") {
    if (!localHttpHost(url.hostname)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message: `${path.join(".")} must use https, or http on localhost`,
      });
    }
  } else if (url.protocol !== "https:") {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: `${path.join(".")} must be http or https` });
  }
  return url;
}

function boolWithDefault(fallback: boolean) {
  return z.preprocess((value) => {
    if (value === undefined || value === "") return fallback;
    if (value === true || value === "true" || value === "1") return true;
    if (value === false || value === "false" || value === "0") return false;
    return value;
  }, z.boolean());
}

export const apiEnvSchema = z.object({
  NODE_ENV: z.preprocess(
    (value) => (value === undefined || value === "" ? "development" : value),
    z.enum(["development", "test", "production"]),
  ),
  API_HOST: stringWithDefault("0.0.0.0"),
  API_PORT: intWithDefault(3001),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: stringWithDefault("redis://127.0.0.1:6379"),
  CORS_ORIGINS: z.preprocess(
    (value) =>
      value === undefined || value === ""
        ? "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"
        : value,
    z.string(),
  ),
  SESSION_COOKIE_NAME: stringWithDefault("7chat_session"),
  SESSION_TTL_SECONDS: intWithDefault(60 * 60 * 24 * 14),
  COOKIE_SECURE: z.preprocess(
    (value) => (value === undefined || value === "" ? "auto" : value),
    z.enum(["auto", "true", "false"]),
  ),
  AUTH_RATE_LIMIT_MAX: intWithDefault(20),
  AUTH_RATE_LIMIT_WINDOW_SECONDS: intWithDefault(60),
  MESSAGE_RATE_LIMIT_MAX: intWithDefault(30),
  MESSAGE_RATE_LIMIT_WINDOW_SECONDS: intWithDefault(10),
  UPLOAD_RATE_LIMIT_MAX: intWithDefault(10),
  UPLOAD_RATE_LIMIT_WINDOW_SECONDS: intWithDefault(60),
  SEARCH_RATE_LIMIT_MAX: intWithDefault(20),
  SEARCH_RATE_LIMIT_WINDOW_SECONDS: intWithDefault(60),
  /// Browser WebSocket URL for the LiveKit server. The API does not use this to sign tokens.
  LIVEKIT_URL: z.preprocess(
    (value) => (value === undefined || value === "" ? "ws://127.0.0.1:7880" : value),
    z.string().regex(/^wss?:\/\/\S+$/, "LIVEKIT_URL must be a ws:// or wss:// URL"),
  ),
  /// Empty means token routes return 503. Do not put this value in browser code.
  LIVEKIT_API_KEY: z.preprocess((value) => (value === undefined || value === null ? "" : value), z.string()),
  LIVEKIT_API_SECRET: z.preprocess((value) => (value === undefined || value === null ? "" : value), z.string()),
  LIVEKIT_TOKEN_TTL_SECONDS: z.preprocess(
    (value) => (value === undefined || value === "" ? 3600 : value),
    z.coerce.number().int().min(60).max(6 * 60 * 60),
  ),
  VOICE_TOKEN_RATE_LIMIT_MAX: intWithDefault(30),
  VOICE_TOKEN_RATE_LIMIT_WINDOW_SECONDS: intWithDefault(60),
  MODERATION_RATE_LIMIT_MAX: intWithDefault(30),
  MODERATION_RATE_LIMIT_WINDOW_SECONDS: intWithDefault(60),
  REPORT_RATE_LIMIT_MAX: intWithDefault(10),
  REPORT_RATE_LIMIT_WINDOW_SECONDS: intWithDefault(60),
  /// Incoming webhook posts per webhook. Same Redis-or-process-local behavior as other limits.
  WEBHOOK_RATE_LIMIT_MAX: intWithDefault(30),
  WEBHOOK_RATE_LIMIT_WINDOW_SECONDS: intWithDefault(60),
  /// When true, a Redis outage refuses limited actions instead of using the process-local counter.
  RATE_LIMIT_REQUIRE_REDIS: boolWithDefault(false),
  ATTACHMENT_MAX_BYTES: intWithDefault(8 * 1024 * 1024),
  /// local writes under UPLOAD_DIR. s3 requires the S3_* settings below.
  STORAGE_DRIVER: z.preprocess(
    (value) => (value === undefined || value === "" ? "local" : value),
    z.enum(["local", "s3"]),
  ),
  UPLOAD_DIR: stringWithDefault("data/uploads"),
  S3_BUCKET: z.preprocess((value) => (value === undefined ? "" : value), z.string()),
  S3_REGION: stringWithDefault("us-east-1"),
  S3_ENDPOINT: z.preprocess((value) => (value === undefined ? "" : value), z.string()),
  S3_ACCESS_KEY_ID: z.preprocess((value) => (value === undefined ? "" : value), z.string()),
  S3_SECRET_ACCESS_KEY: z.preprocess((value) => (value === undefined ? "" : value), z.string()),
  S3_FORCE_PATH_STYLE: boolWithDefault(false),
  ARGON2_MEMORY_KIB: intWithDefault(19456),
  ARGON2_TIME_COST: intWithDefault(2),
  ARGON2_PARALLELISM: intWithDefault(1),
  TRUST_PROXY: boolWithDefault(false),
  ENABLE_SWAGGER: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.enum(["true", "false"]).optional(),
  ),
  STAFF_EMAILS: z.preprocess((value) => (value === undefined ? "" : value), z.string()),
  PUBLIC_APP_URL: stringWithDefault("http://localhost:5173"),
  MAIL_FROM: stringWithDefault("7Chat <noreply@localhost>"),
  SMTP_URL: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : value),
    z.string().min(1).optional(),
  ),
  /// Off by default. Password login stays available either way.
  OIDC_ENABLED: boolWithDefault(false),
  OIDC_ISSUER: optionalString,
  OIDC_CLIENT_ID: stringWithDefault("7chat"),
  OIDC_REDIRECT_URI: optionalString,
}).superRefine((value, ctx) => {
  if (!value.OIDC_ENABLED) return;
  const issuer = absoluteUrl(value.OIDC_ISSUER, ["OIDC_ISSUER"], ctx);
  if (issuer) {
    if (issuer.search || issuer.hash || !/^\/realms\/[A-Za-z0-9][A-Za-z0-9_-]*$/.test(issuer.pathname)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["OIDC_ISSUER"],
        message: "OIDC_ISSUER must be a Keycloak realm issuer, such as http://localhost:8080/realms/sevenlabs",
      });
    }
  }
  const redirect = absoluteUrl(value.OIDC_REDIRECT_URI, ["OIDC_REDIRECT_URI"], ctx);
  if (redirect && (redirect.search || redirect.hash || redirect.pathname !== "/api/v1/auth/oidc/callback")) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["OIDC_REDIRECT_URI"],
      message: "OIDC_REDIRECT_URI must be the /api/v1/auth/oidc/callback path on the web origin",
    });
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value.OIDC_CLIENT_ID)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["OIDC_CLIENT_ID"],
      message: "OIDC_CLIENT_ID must be a client id",
    });
  }
});

export type ApiEnv = z.infer<typeof apiEnvSchema>;

export function parseApiEnv(source: Record<string, unknown> = process.env): ApiEnv {
  const parsed = apiEnvSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid API environment: ${details}`);
  }
  return parsed.data;
}

export function parseStaffEmails(value: string): string[] {
  return value
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);
}

export function parseCorsOrigins(value: string): string[] {
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/** Secure cookies in production unless COOKIE_SECURE explicitly overrides. */
export function resolveCookieSecure(env: Pick<ApiEnv, "COOKIE_SECURE" | "NODE_ENV">): boolean {
  if (env.COOKIE_SECURE === "true") return true;
  if (env.COOKIE_SECURE === "false") return false;
  return env.NODE_ENV === "production";
}

export interface OidcSettings {
  issuer: string;
  clientId: string;
  redirectUri: string;
}

/** Null while Seven Labs ID sign-in is off. Password login does not read this. */
export function oidcSettings(
  env: Pick<ApiEnv, "OIDC_ENABLED" | "OIDC_ISSUER" | "OIDC_CLIENT_ID" | "OIDC_REDIRECT_URI">,
): OidcSettings | null {
  if (!env.OIDC_ENABLED || !env.OIDC_ISSUER || !env.OIDC_REDIRECT_URI) return null;
  return {
    issuer: env.OIDC_ISSUER,
    clientId: env.OIDC_CLIENT_ID,
    redirectUri: env.OIDC_REDIRECT_URI,
  };
}

export function resolveSwaggerEnabled(env: Pick<ApiEnv, "ENABLE_SWAGGER" | "NODE_ENV">): boolean {
  if (env.ENABLE_SWAGGER === "true") return true;
  if (env.ENABLE_SWAGGER === "false") return false;
  return env.NODE_ENV !== "production";
}
