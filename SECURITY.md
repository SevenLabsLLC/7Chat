# Security

Milestone 1 threat model: protect account passwords and session secrets on a single API, and do not pretend later controls exist.

## In place

- Passwords are hashed with Argon2id (`type: argon2id`) using the memory, time, and parallelism values from the environment. The encoded hash is checked in unit tests (`$argon2id$` and `m=19456,t=2,p=1` by default).
- Login does not say whether the email or username exists. A missing user still runs a verify against a dummy hash so the failure is not a fast reject.
- Registration can return "email already exists" or "username taken". That is an enumeration tradeoff so people can correct the form. Auth routes are rate limited.
- Session tokens are 32 random bytes. Postgres stores SHA-256 only. Logout sets `revokedAt`. Expired rows do not authenticate.
- The web cookie is `HttpOnly` and `SameSite=Lax`. `Secure` is on in production when `COOKIE_SECURE=auto`. Local HTTP compose sets `COOKIE_SECURE=false` on purpose. Do not use that setting on a public host.
- The browser app keeps the session in the cookie. It does not copy `sessionToken` into `localStorage`. Native clients should put the bearer token in platform secure storage. Bearer wins over the cookie when both are sent, so a native client can be explicit.
- `SameSite=Lax` withholds the cookie on cross-site POSTs, which is the CSRF control for cookie auth in this milestone. There is no separate CSRF token yet.
- CORS allows only origins listed in `CORS_ORIGINS`, with credentials. Requests with no `Origin` (native apps, curl) are allowed.
- Auth bodies are validated on the server with Zod. Passwords are capped at 128 characters.
- `AuthRateLimitGuard` counts attempts per IP in Redis (`INCR` + `EXPIRE`). Over the limit returns 429 and `Retry-After`. If Redis is down, the count is in-process only and is not a cluster-wide limit.
- `PermissionsGuard` checks bits assigned by the server. The client cannot send a permission set.
- Helmet is enabled. Content-Security-Policy is off so the Swagger UI can load. That is a gap, not a finished browser policy.
- Production error responses do not include stack traces.
- `.env` is gitignored. `.env.example` has local defaults only. The Compose password `7chat` is a development default.

## Not in place

- Email verification, password reset, TOTP, WebAuthn, account lockout beyond the auth rate limit, and CAPTCHA.
- A content security policy on the web app.
- Session rotation on login beyond issuing a new row (old rows remain until they expire or are logged out). Login does not revoke other sessions.
- Audit logging, security headers on the static web image beyond nginx defaults, and dependency update automation.
- End-to-end encryption. Nothing in this milestone encrypts message contents because messages do not exist. Do not describe 7Chat as an E2E product.
- Redis rate limits fail open to an in-process counter. A production deployment that needs a hard global limit should treat Redis as required and change this fallback.

## Reporting

There is no public disclosure program yet. Keep reports inside Seven Labs until one exists.
