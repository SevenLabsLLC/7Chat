import { resolveCookieSecure, type ApiEnv } from "@7chat/config";
import type { CookieOptions, Request, Response } from "express";

export function sessionCookieOptions(env: ApiEnv): CookieOptions {
  return {
    httpOnly: true,
    secure: resolveCookieSecure(env),
    sameSite: "lax",
    path: "/",
    maxAge: env.SESSION_TTL_SECONDS * 1000,
  };
}

export function setSessionCookie(res: Response, env: ApiEnv, token: string): void {
  res.cookie(env.SESSION_COOKIE_NAME, token, sessionCookieOptions(env));
}

export function clearSessionCookie(res: Response, env: ApiEnv): void {
  const options = sessionCookieOptions(env);
  res.clearCookie(env.SESSION_COOKIE_NAME, {
    httpOnly: options.httpOnly,
    secure: options.secure,
    sameSite: options.sameSite,
    path: options.path,
  });
}

export function tokenFromCookieHeader(header: string | undefined, cookieName: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    if (name !== cookieName) continue;
    const value = decodeURIComponent(part.slice(separator + 1).trim());
    return value.length > 0 ? value : null;
  }
  return null;
}

/** `Authorization: Bot <token>` is a bot credential, not a session. */
export function readBotToken(req: Request): string | null {
  const header = req.header("authorization");
  if (!header) return null;
  const match = /^Bot\s+(\S+)$/i.exec(header.trim());
  return match?.[1] ? match[1] : null;
}

export function readSessionToken(req: Request, cookieName: string): string | null {
  const header = req.header("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  const cookie = req.cookies?.[cookieName];
  return typeof cookie === "string" && cookie.length > 0 ? cookie : null;
}
