# Security

Threat model: protect account passwords and session secrets, and authorize every community and message read or write on the server. Do not describe controls that are not in the tree.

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
- Community and channel reads and writes call `AccessService` on the server. A member without `ViewChannel` cannot list, read, or post in that channel. A member without `ManageRoles` cannot create roles. The web hides buttons it knows about, and the API still returns 403 if those calls are made anyway.
- Message bodies are validated with Zod and rate limited per user (`MESSAGE_RATE_LIMIT_MAX` per window, default 30 per 10 seconds) with the same Redis-or-process-local behavior as auth limits.
- Socket.IO rejects the handshake unless the cookie or bearer token resolves to a live session. Bearer wins over the cookie, matching HTTP.
- Messages are stored as markdown source. The web renderer escapes `<`, `>`, and the other HTML characters before it adds formatting tags, so a message cannot run a script or an event handler. That escaping does not inspect uploaded bytes.
- Attachment upload checks the declared type, the extension, and the file signature against an allowlist, and rejects files over `ATTACHMENT_MAX_BYTES`. Uploads and search are rate limited per user with the same Redis-or-process-local counter as messages. Download checks that the caller can read the conversation the file is attached to. A stored `communityId` that does not match that conversation is refused. Images are served inline. Other types use `Content-Disposition: attachment`. Every download sets `X-Content-Type-Options: nosniff`. `scanStatus` stays `not_scanned`. No malware scanner runs.
- Search only queries conversation ids the caller can read. An empty readable set returns no hits.
- Direct messages are refused when either person has blocked the other. Group and channel reads still require membership or channel permission. Thread reads use the parent conversation's access check.
- Email verification and password reset tokens are 32 random bytes. Postgres stores SHA-256 only. A reset revokes every live session for that account. The reset request does not say whether the email exists.
- `staff` is loaded from the user row on each request. Admin routes return 403 for a signed-in account that is not staff. `STAFF_EMAILS` is an environment list applied at startup, not a field the client can send.
- The Android token file helper sets owner read and write only. That is not encrypted device storage. There is no APK in this tree.
- Helmet is enabled. Content-Security-Policy is off so the Swagger UI can load. That is a gap, not a finished browser policy.
- Production error responses do not include stack traces.
- Voice and call tokens are minted only after the session is loaded and the server allows the room. A voice channel requires `ViewChannel`. A direct or group call requires membership, and a block refuses a direct call. The LiveKit API secret is read from the API environment and is not returned in the token response. Token requests are rate limited per user. The local pair `devkey` / `local-dev-livekit-secret-change-me` in `.env.example` and `infrastructure/livekit/livekit.yaml` is a development default, not a production secret.
- `.env` is gitignored. `.env.example` has local defaults only. The Compose password `7chat` is a development default. Media sent through LiveKit is not end-to-end encrypted.

## Not in place

- TOTP, WebAuthn, account lockout beyond the auth rate limit, and CAPTCHA. Email verification does not block sign-in.
- Inbox delivery when `SMTP_URL` is unset. The worker still marks the outbox row sent.
- A content security policy on the web app.
- Session rotation on login beyond issuing a new row (old rows remain until they expire or are logged out). Login does not revoke other sessions.
- Audit logging, security headers on the static web image beyond nginx defaults, and dependency update automation.
- End-to-end encryption. Message text and attachment bytes are stored in the clear. Do not describe 7Chat as an E2E product.
- Profile image upload. Avatar and banner fields are URLs the client sends. `POST /api/v1/users/me/media` returns 501. Message attachments are stored separately and are not a scan of those URLs.
- Malware scanning, browser push, notification email, and quiet-hour enforcement.
- A separate realtime process, TURN, and moderation actions.
- Redis rate limits fail open to an in-process counter. A production deployment that needs a hard global limit should treat Redis as required and change this fallback.

## Reporting

There is no public disclosure program yet. Keep reports inside Seven Labs until one exists.
