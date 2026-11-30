import { describe, expect, it } from "vitest";
import {
  OidcFlowError,
  appUrl,
  authorizationErrorCode,
  decideOidcLink,
  decodeOidcTransaction,
  encodeOidcTransaction,
  identityFromClaims,
  oidcCallbackUrl,
  oidcErrorCode,
  oidcSignInErrorUrl,
  type LinkedAccount,
  type OidcIdentity,
} from "./oidc-flow";

const issuer = "http://localhost:8080/realms/sevenlabs";

function identity(overrides: Partial<OidcIdentity> = {}): OidcIdentity {
  return {
    issuer,
    subject: "subject-1",
    email: "ada@example.com",
    emailVerified: true,
    ...overrides,
  };
}

function account(overrides: Partial<LinkedAccount> = {}): LinkedAccount {
  return {
    id: "user-1",
    bot: false,
    oidcIssuer: null,
    oidcSubject: null,
    ...overrides,
  };
}

describe("identityFromClaims", () => {
  it("reads issuer, subject, and a verified email", () => {
    expect(
      identityFromClaims(
        {
          iss: issuer,
          sub: "subject-1",
          email: "Ada@Example.com",
          email_verified: true,
          realm_access: { roles: ["operator"] },
          preferred_username: "operator",
        },
        issuer,
      ),
    ).toEqual({
      issuer,
      subject: "subject-1",
      email: "ada@example.com",
      emailVerified: true,
    });
  });

  it("rejects a different issuer, an unverified email, and a missing subject", () => {
    expect(() => identityFromClaims({ iss: "https://other.example", sub: "subject-1", email: "ada@example.com", email_verified: true }, issuer)).toThrow(
      OidcFlowError,
    );
    expect(() => identityFromClaims({ iss: issuer, sub: "subject-1", email: "ada@example.com", email_verified: false }, issuer)).toThrow(
      /unverified/,
    );
    expect(() => identityFromClaims({ iss: issuer, email: "ada@example.com", email_verified: true }, issuer)).toThrow(/invalid/);
  });
});

describe("decideOidcLink", () => {
  it("links the existing email and then signs in by subject", () => {
    const first = decideOidcLink({ identity: identity(), bySubject: null, byEmail: account() });
    expect(first).toEqual({ action: "sign-in", userId: "user-1", linkSubject: true });

    const again = decideOidcLink({
      identity: identity({ email: "renamed@example.com" }),
      bySubject: account({ oidcIssuer: issuer, oidcSubject: "subject-1" }),
      byEmail: account({ id: "someone-else", oidcSubject: "other" }),
    });
    expect(again).toEqual({ action: "sign-in", userId: "user-1", linkSubject: false });
  });

  it("does not create an account, attach a bot, or steal a linked email", () => {
    expect(decideOidcLink({ identity: identity(), bySubject: null, byEmail: null })).toEqual({
      action: "reject",
      reason: "not_linked",
    });
    expect(decideOidcLink({ identity: identity(), bySubject: null, byEmail: account({ bot: true }) })).toEqual({
      action: "reject",
      reason: "bot",
    });
    expect(
      decideOidcLink({
        identity: identity(),
        bySubject: null,
        byEmail: account({ oidcIssuer: issuer, oidcSubject: "other-subject" }),
      }),
    ).toEqual({ action: "reject", reason: "linked_elsewhere" });
    expect(decideOidcLink({ identity: identity({ emailVerified: false }), bySubject: account(), byEmail: null })).toEqual({
      action: "reject",
      reason: "unverified",
    });
  });
});

describe("transaction cookie and callback url", () => {
  it("round-trips the PKCE transaction and drops a short value", () => {
    const transaction = { state: "s".repeat(32), nonce: "n".repeat(32), codeVerifier: "v".repeat(48) };
    expect(decodeOidcTransaction(encodeOidcTransaction(transaction))).toEqual(transaction);
    expect(decodeOidcTransaction("not-json")).toBeNull();
  });

  it("keeps the registered redirect path and copies the authorization response", () => {
    const url = oidcCallbackUrl(
      "http://localhost:5173/api/v1/auth/oidc/callback",
      "/api/v1/auth/oidc/callback?code=abc&state=xyz&session_state=sess",
    );
    expect(url.origin).toBe("http://localhost:5173");
    expect(url.pathname).toBe("/api/v1/auth/oidc/callback");
    expect(url.searchParams.get("code")).toBe("abc");
    expect(url.searchParams.get("state")).toBe("xyz");
  });

  it("sends failures back to the 7Chat sign-in page", () => {
    expect(appUrl("http://localhost:5173", "/")).toBe("http://localhost:5173/");
    expect(oidcSignInErrorUrl("http://localhost:5173", "not_linked")).toBe(
      "http://localhost:5173/sign-in?oidc=not_linked",
    );
    expect(authorizationErrorCode("access_denied")).toBe("denied");
    expect(oidcErrorCode(new OidcFlowError("bot"))).toBe("bot");
    expect(oidcErrorCode(Object.assign(new Error("fetch failed"), { cause: { code: "ECONNREFUSED" } }))).toBe(
      "unavailable",
    );
    expect(oidcErrorCode(new Error("bad token"))).toBe("invalid");
  });
});
