# Security

Threat model: protect account passwords and session secrets, and authorize every community and message read or write on the server. Do not describe controls that are not in the tree.

## In place

- Passwords are hashed with Argon2id (`type: argon2id`) using the memory, time, and parallelism values from the environment. The encoded hash is checked in unit tests (`$argon2id$` and `m=19456,t=2,p=1` by default).
- Login does not say whether the email or username exists. A missing user still runs a verify against a dummy hash so the failure is not a fast reject.
- Registration can return "email already exists" or "username taken". That is an enumeration tradeoff so people can correct the form. Auth routes are rate limited.
- Session tokens are 32 random bytes. Postgres stores SHA-256 only. Logout sets `revokedAt`. Expired rows do not authenticate.
- The web cookie is `HttpOnly` and `SameSite=Lax`. `Secure` is on in production when `COOKIE_SECURE=auto`. Local HTTP compose sets `COOKIE_SECURE=false` on purpose. Do not use that setting on a public host.
- Seven Labs ID sign-in is off unless `OIDC_ENABLED=true`. The API uses `openid-client` for discovery, S256 PKCE, the code exchange, and ID token checks. It does not implement OAuth or token signatures itself. The PKCE cookie is `HttpOnly` on the 7Chat host. Keycloak's session cookie is not read. A verified email links an existing user. The token's roles do not set `staff` or community membership. No 7Chat row is created for an unknown email. Password hashes are left as they are. With the flag off, start and callback return 404 and the password form is the login.
- The browser app keeps the session in the cookie. It does not copy `sessionToken` into `localStorage`. Native clients should put the bearer token in platform secure storage. Bearer wins over the cookie when both are sent, so a native client can be explicit.
- `SameSite=Lax` withholds the cookie on cross-site POSTs, which is the CSRF control for cookie auth in this milestone. There is no separate CSRF token yet.
- CORS allows only origins listed in `CORS_ORIGINS`, with credentials. Requests with no `Origin` (native apps, curl) are allowed.
- Auth bodies are validated on the server with Zod. Passwords are capped at 128 characters.
- `AuthRateLimitGuard` counts attempts per IP in Redis (`INCR` + `EXPIRE`). Over the limit returns 429 and `Retry-After`. If Redis is down, the count is in-process only and is not a cluster-wide limit.
- `PermissionsGuard` checks bits assigned by the server. The client cannot send a permission set.
- Community and channel reads and writes call `AccessService` on the server. A member without `ViewChannel` cannot list, read, or post in that channel. A member without `ManageRoles` cannot create roles. The web hides buttons it knows about, and the API still returns 403 if those calls are made anyway.
- Message bodies are validated with Zod and rate limited per user (`MESSAGE_RATE_LIMIT_MAX` per window, default 30 per 10 seconds) with the same Redis-or-process-local behavior as auth limits.
- Socket.IO rejects the handshake unless the cookie or bearer token resolves to a live session. Bearer wins over the cookie, matching HTTP.
- Message, reaction, poll, and thread events go to user rooms of people who can read that conversation. A member without `ViewChannel` does not receive a private channel's live events. Logout, password reset, and staff session revoke disconnect matching sockets. Leave, kick, and ban drop that user from the community presence room.
- Messages are stored as markdown source. The web renderer escapes `<`, `>`, and the other HTML characters before it adds formatting tags, so a message cannot run a script or an event handler. That escaping does not inspect uploaded bytes.
- Attachment upload checks the declared type, the extension, and the file signature against an allowlist, and rejects files over `ATTACHMENT_MAX_BYTES`. Uploads and search are rate limited per user with the same Redis-or-process-local counter as messages. Download checks that the caller can read the conversation the file is attached to. A stored `communityId` that does not match that conversation is refused. Images are served inline. Other types use `Content-Disposition: attachment`. Every download sets `X-Content-Type-Options: nosniff`. `scanStatus` stays `not_scanned`. No malware scanner runs.
- Profile and community images check the file signature, reject SVG and HTML, re-encode to WebP, and drop location metadata. Reading the bytes requires a session. A private community image also requires membership. Replacing or removing an image deletes the previous stored object. These files are not malware-scanned. An older `http(s)` URL is still returned as stored and is not fetched by the API.
- Search only queries conversation ids the caller can read. An empty readable set returns no hits.
- Direct messages are refused when either person has blocked the other. Group and channel reads still require membership or channel permission. Thread reads use the parent conversation's access check.
- Email verification and password reset tokens are 32 random bytes. Postgres stores SHA-256 only. Confirm claims the token with `usedAt IS NULL`, so a second confirm fails. A reset revokes every live session for that account and disconnects that account's sockets. The reset request does not say whether the email exists.
- `staff` is loaded from the user row on each request. Admin routes return 403 for a signed-in account that is not staff. `STAFF_EMAILS` is an environment list applied at startup, not a field the client can send. The staff app does not add a second factor. TOTP is not implemented.
- Community moderation is checked on the server. `ModerateMembers` is required to warn, timeout, kick, ban, unban, edit the keyword list, set slow mode, and decide an appeal. `ViewAuditLog` is required to read that community's audit log. The web hides those controls, and the API still returns 403 without the bit.
- A member cannot warn, timeout, kick, or ban themselves. A non-owner cannot do those things to the owner. Assigning a role uses the same grant check as creating one: a non-owner cannot give a permission they do not hold, including to themselves, and cannot grant `Administrator`.
- A timeout is stored until a timestamp. Sends, edits, forum posts, and forum replies in that community are refused until then. Slow mode on a text channel refuses a second message from the same author inside the window. A community keyword is a case-insensitive substring. A match is not stored as a message, and the attempt is an audit row. None of this is a machine-learning moderator.
- Bans are checked on public join and invite join. One appeal can be filed per ban. Accepting it clears the ban and writes an audit row.
- Reports and moderation writes are rate limited per user with the same Redis-or-process-local counter as other limits. A report on a message requires that the caller can read it.
- Every completed moderation action above writes an `AuditEvent` row. Staff can list recent reports and audit events. Marking a report reviewed is the whole review action.
- `FileTokenStore` in the JVM client sets owner read and write only. That file is the tested stand-in, not device storage. The Android app stores the bearer token in encrypted platform storage and does not put it in a world-readable file. A debug APK can be built with the Android SDK. No emulator system image is installed in this repo. The app does not decide channel permissions. The API does.
- Helmet is enabled, including `X-Frame-Options: DENY`. The API sets a content security policy. With Swagger off it is `default-src 'none'`. With Swagger on, inline scripts and styles are allowed so the docs UI can load. That looser policy is the Swagger exception, not the production default. Production turns Swagger off unless `ENABLE_SWAGGER=true`.
- The web nginx config sends `nosniff`, `Referrer-Policy`, frame denial, and a content security policy. Scripts stay on this origin, plus `blob:` for LiveKit workers. Inline style attributes are allowed because accent colors and the virtualized message list set them. `img-src` allows `http:` and `https:` because avatar and banner fields are URLs the API already accepts. `connect-src` allows `http:`, `https:`, `ws:`, and `wss:` because the LiveKit URL is deployment-specific. The Vite dev server does not send this policy. The TLS edge does not publish `/api/v1/metrics`.
- `GET /api/v1/metrics` is unauthenticated Prometheus text for one process. Labels are dependency, method, and status class. Request paths are not included. It is not an audit log.
- `RATE_LIMIT_REQUIRE_REDIS=false` is the default: a Redis outage keeps the process-local counter. `true` returns 503 for limited actions until Redis answers. Presence still uses process memory in that case. Health still returns 200 when only Redis is down.
- Production error responses do not include stack traces.
- Bot tokens are 32 random bytes. Postgres stores SHA-256 only. `Authorization: Bot` resolves that hash and does not fall through to a session cookie. Revoked tokens fail. The raw token is returned once at creation. Logout does not revoke bot tokens. Bot accounts cannot sign in with a password, and a password reset for a bot address does not send mail.
- A bot token is a member of communities where someone with `ManageCommunity` installed it. Reads and sends use the same permission checks as other members. Bot tokens receive `403` on account, friend, moderation, voice, admin, developer-management, and community-management routes. A bot cannot join a community by itself, and it cannot open a direct message.
- Incoming webhook secrets are 32 random bytes, stored as SHA-256. The execute route has no session. An unknown id, a wrong token, and a revoked webhook all return `404`. Posts are rate limited per webhook id. A community keyword rejects the body. The limit is not a global cap across webhook ids.
- Slash command invocations are stored for the installed bot. The API does not POST them to a URL. A bot token reads and answers its own pending rows. A user session cannot read them.
- Voice and call tokens are minted only after the session is loaded and the server allows the room. A voice channel requires `ViewChannel`. A direct or group call requires membership, and a block refuses a direct call. The LiveKit API secret is read from the API environment and is not returned in the token response. Token requests are rate limited per user. The local pair `devkey` / `local-dev-livekit-secret-change-me` in `.env.example` and `infrastructure/livekit/livekit.yaml` is a development default, not a production secret.
- `.env` is gitignored. `.env.example` has local defaults only. The Compose password `7chat` is a development default. Media sent through LiveKit is not end-to-end encrypted.

## Not in place

- TOTP, WebAuthn, account lockout beyond the auth rate limit, and CAPTCHA. Email verification does not block sign-in.
- Inbox delivery when `SMTP_URL` is unset. The worker still marks the outbox row sent.
- Session rotation on login beyond issuing a new row (old rows remain until they expire or are logged out). Login does not revoke other sessions.
- Audit logging of events other than the moderation actions in Milestone 5. Login, role edits, and message deletes are not audit rows.
- End-to-end encryption. Message text and attachment bytes are stored in the clear. Do not describe 7Chat as an E2E product.
- Fetching an older avatar or banner `http(s)` URL. The API stores the URL and does not download it. Message attachments are a separate object and are not a scan of that URL.
- Malware scanning, browser push, notification email, and quiet-hour enforcement.
- A separate realtime process, TURN, machine-learning moderation, a trust-and-safety case system, and anti-raid scoring.
- Outgoing bot callbacks, a public bot directory, and typed slash-command arguments. Incoming webhooks do not use the author's slow mode or community timeout. Webhook posts are limited per webhook id, not per caller address.
- Redis rate limits still fail open unless `RATE_LIMIT_REQUIRE_REDIS=true`. That flag is set in `docker-compose.production.yml`. A dev process leaves it off. Presence is not covered by the flag.

## Reporting

There is no public disclosure program yet. Keep reports inside Seven Labs until one exists.
