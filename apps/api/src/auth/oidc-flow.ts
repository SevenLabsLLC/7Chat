import { emailSchema } from "@7chat/validation";

export const OIDC_SCOPES = "openid email profile";

export const OIDC_ERROR_CODES = [
  "invalid",
  "denied",
  "unavailable",
  "unverified",
  "not_linked",
  "bot",
  "linked_elsewhere",
  "issuer_mismatch",
] as const;

export type OidcErrorCode = (typeof OIDC_ERROR_CODES)[number];

export class OidcFlowError extends Error {
  readonly code: OidcErrorCode;

  constructor(code: OidcErrorCode) {
    super(code);
    this.name = "OidcFlowError";
    this.code = code;
  }
}

/** Claims 7Chat is willing to read. Realm roles are not copied. */
export interface OidcIdentity {
  issuer: string;
  subject: string;
  email: string;
  emailVerified: boolean;
}

export interface OidcTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
}

export interface LinkedAccount {
  id: string;
  bot: boolean;
  oidcIssuer: string | null;
  oidcSubject: string | null;
}

export type OidcLinkDecision =
  | { action: "sign-in"; userId: string; linkSubject: boolean }
  | { action: "reject"; reason: OidcErrorCode };

export function identityFromClaims(claims: Record<string, unknown>, expectedIssuer: string): OidcIdentity {
  if (typeof claims.iss !== "string" || claims.iss !== expectedIssuer) {
    throw new OidcFlowError("issuer_mismatch");
  }
  if (typeof claims.sub !== "string" || claims.sub.length < 1 || claims.sub.length > 255 || /\s/.test(claims.sub)) {
    throw new OidcFlowError("invalid");
  }
  if (typeof claims.email !== "string" || claims.email_verified !== true) {
    throw new OidcFlowError("unverified");
  }
  const email = emailSchema.safeParse(claims.email);
  if (!email.success) throw new OidcFlowError("invalid");
  return {
    issuer: claims.iss,
    subject: claims.sub,
    email: email.data,
    emailVerified: true,
  };
}

/**
 * A Seven Labs account does not create a 7Chat user, set staff, or join a community.
 * An existing row is reused so its messages and memberships stay put.
 */
export function decideOidcLink(input: {
  identity: OidcIdentity;
  bySubject: LinkedAccount | null;
  byEmail: LinkedAccount | null;
}): OidcLinkDecision {
  if (!input.identity.emailVerified) return { action: "reject", reason: "unverified" };
  const { identity, bySubject, byEmail } = input;
  if (bySubject) {
    if (bySubject.bot) return { action: "reject", reason: "bot" };
    if (bySubject.oidcIssuer !== identity.issuer || bySubject.oidcSubject !== identity.subject) {
      return { action: "reject", reason: "issuer_mismatch" };
    }
    return { action: "sign-in", userId: bySubject.id, linkSubject: false };
  }
  if (!byEmail) return { action: "reject", reason: "not_linked" };
  if (byEmail.bot) return { action: "reject", reason: "bot" };
  if (byEmail.oidcSubject && byEmail.oidcSubject !== identity.subject) {
    return { action: "reject", reason: "linked_elsewhere" };
  }
  if (byEmail.oidcIssuer && byEmail.oidcIssuer !== identity.issuer) {
    return { action: "reject", reason: "issuer_mismatch" };
  }
  const already = byEmail.oidcSubject === identity.subject && byEmail.oidcIssuer === identity.issuer;
  return { action: "sign-in", userId: byEmail.id, linkSubject: !already };
}

export function encodeOidcTransaction(transaction: OidcTransaction): string {
  return Buffer.from(JSON.stringify(transaction), "utf8").toString("base64url");
}

export function decodeOidcTransaction(value: string): OidcTransaction | null {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    const { state, nonce, codeVerifier } = record;
    if (typeof state !== "string" || typeof nonce !== "string" || typeof codeVerifier !== "string") return null;
    if (![state, nonce, codeVerifier].every((part) => part.length >= 16 && part.length <= 256)) return null;
    return { state, nonce, codeVerifier };
  } catch {
    return null;
  }
}

/** Callback URL registered with Keycloak, plus the query the browser actually received. */
export function oidcCallbackUrl(redirectUri: string, originalUrl: string): URL {
  const url = new URL(redirectUri);
  url.search = "";
  url.hash = "";
  const query = originalUrl.includes("?") ? originalUrl.slice(originalUrl.indexOf("?") + 1) : "";
  const params = new URLSearchParams(query);
  for (const [key, value] of params) url.searchParams.append(key, value);
  return url;
}

export function appUrl(publicAppUrl: string, path: string): string {
  const base = publicAppUrl.endsWith("/") ? publicAppUrl : `${publicAppUrl}/`;
  return new URL(path, base).toString();
}

export function oidcSignInErrorUrl(publicAppUrl: string, code: OidcErrorCode): string {
  const url = new URL(appUrl(publicAppUrl, "/sign-in"));
  url.searchParams.set("oidc", code);
  return url.toString();
}

export function oidcErrorCode(error: unknown): OidcErrorCode {
  if (error instanceof OidcFlowError) return error.code;
  if (isNetworkError(error)) return "unavailable";
  return "invalid";
}

export function authorizationErrorCode(error: string | null): OidcErrorCode {
  if (error === "access_denied" || error === "login_required" || error === "consent_required") return "denied";
  return "invalid";
}

function isNetworkError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { name?: unknown; message?: unknown; code?: unknown; cause?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  if (["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT", "ECONNRESET"].includes(code)) return true;
  if (record.name === "AbortError" || record.name === "TimeoutError") return true;
  if (record.message === "fetch failed") return true;
  return isNetworkError(record.cause);
}
