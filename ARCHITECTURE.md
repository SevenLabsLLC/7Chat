# Architecture

7Chat is a modular monolith. Accounts, communities, messages, attachments, search, and Socket.IO live in `apps/api`. `apps/gateway` is still a separate package and does not start a socket server.

## Package manager

pnpm workspaces (`pnpm-workspace.yaml`). npm workspaces would also link packages, and we did not need that extra layer of tooling.

pnpm is the better fit for a long-lived monorepo:

- The content-addressable store keeps installs small as apps are added.
- The default isolated `node_modules` layout rejects phantom dependencies. That matters once `apps/api`, `apps/gateway`, and `apps/web` depend on different subsets of `packages/*`.
- The `workspace:*` protocol makes internal packages explicit.
- CI uses `pnpm/action-setup` with the version pinned in `packageManager`.

## Processes

| Process | Now | Later |
| --- | --- | --- |
| `apps/api` | NestJS HTTP API and Socket.IO. Auth, communities, messages, attachments, search, notifications, forums, polls, bookmarks, presence, LiveKit tokens, moderation, bots, incoming webhooks, and slash commands | A dedicated fanout process only if this process should stop holding sockets |
| `apps/web` | Vite React UI for communities, text, forums, friends, direct messages, and LiveKit calls | Other later clients |
| `apps/gateway` | Exits after printing that realtime lives in the API | Optional Socket.IO fanout process. Not started |
| `apps/worker` | BullMQ consumer for verification and password-reset mail | Other background jobs |
| `apps/admin` | Staff UI: accounts, communities, session revoke, report queue, audit list. No admin MFA | Later staff tools |
| `apps/android` | Compose device UI and JVM bearer client. Register, sign in, encrypted token storage, text channels. No device voice | Store release, voice, forums, direct messages |

PostgreSQL is the system of record, including attachment metadata, the message search vector, voice-channel join rows, moderation rows (warnings, timeouts, bans, appeals, keywords, reports, audit events), and bot rows (accounts, token hashes, installs, incoming webhooks, slash commands, and command interactions). Redis holds auth, message, upload, search, voice-token, moderation, report, and webhook rate-limit counters, plus presence, when it is reachable. Sessions themselves are rows in Postgres, so a Redis restart does not sign people out. If Redis is down, the API logs a warning and keeps rate limits and presence in process memory. That fallback is weaker (not shared across instances) and is called out in [SECURITY.md](SECURITY.md).

Uploaded bytes go to `UPLOAD_DIR` when `STORAGE_DRIVER=local`. `STORAGE_DRIVER=s3` uses the AWS SDK against `S3_BUCKET`. Message attachments and profile or community images share that choice. Profile images are re-encoded to WebP before they are stored. Message search is a Postgres `tsvector` and `plainto_tsquery`. Meilisearch is not part of this process.

## Realtime

Socket.IO is attached to the API HTTP server at `/socket.io`. The handshake accepts the same session as HTTP: `Authorization: Bearer` wins, then the `7chat_session` cookie. A missing or revoked session is rejected before the connection is established. The web app does not put the session token in `localStorage`. In development, Vite proxies `/api` and `/socket.io` so the cookie stays first-party.

Message sends stay on HTTP, where Zod, the channel permission check, and the send rate limit run. The API then emits `message:create`, `message:update`, and `message:delete` to the user rooms of people who can read that conversation. A channel event goes only to members who still have `ViewChannel`. A private channel does not fan out to the whole community. Direct and group events go to each member's user room. Reactions, poll counts, thread replies, and in-app notifications use the same user rooms. `voice:changed` goes to user rooms and carries channel or conversation ids, not participant names. Typing is emitted only to sockets that joined that conversation after a write check. Presence is a Redis record updated when a socket connects, disconnects, or heartbeats. Community rooms still carry presence. The displayed status stays up for 20 seconds after the last socket drops. Logout, password reset, and staff session revoke disconnect the matching sockets. A socket whose session is gone is also dropped on the 30-second presence pulse. Leave, kick, and ban remove that user from the community room.

`apps/gateway` is still a stub. The architecture kept that package so a later deployment can move fanout off the request process without rewriting clients. That split is not done: a second process would need its own copy of session lookup and permission checks before it could safely emit, and the product is still one API instance. The stub prints that reason and exits.

## Shared packages

| Package | Role |
| --- | --- |
| `@7chat/types` | Response shapes shared by the API, SDK, gateway, and worker |
| `@7chat/validation` | Zod schemas for register and login. The API pipe and the web forms both use them |
| `@7chat/config` | `parseApiEnv` for the API process |
| `@7chat/permissions` | Bigint permission bits, `hasPermission`, `assertPermission`. The API `PermissionsGuard` calls `checkPermission` |
| `@7chat/ui` | Brand name, heptagon mark paths, theme palettes, and `tokens.css` for color, spacing, type, radius, shadow, and motion |
| `@7chat/sdk` | `SevenChatClient` for the HTTP API, including bots, incoming webhooks, and slash commands. Sends cookies, an optional bearer token, or `Authorization: Bot` when `getBotToken` is set |

Packages compile to CommonJS so the Nest API can `require` them. Vite consumes that build.

## Auth for two clients

One server-side session row. The raw token is 32 random bytes, stored only as SHA-256.

- Web: `Set-Cookie` with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when `COOKIE_SECURE=true` or when that flag is `auto` and `NODE_ENV=production`. The Vite dev server and the Compose web nginx proxy `/api` on the same origin so the browser will store and send the cookie. The web app does not write the token into `localStorage`.
- Bearer clients: register and login JSON include `sessionToken`. `Authorization: Bearer` resolves the same hash. The Android app stores that token in encrypted platform storage and sends it on later calls. `FileTokenStore` remains the JVM test stand-in and is not the device store.

Logout revokes the session row and clears the cookie. A revoked token fails both cookie and bearer calls.

## Authorization

`AuthGuard` loads the user from the session and sets `request.permissions` to `0n`. That field is not a community role. Community and channel routes call `AccessService`, which loads the owner flag, the default role, assigned roles, and channel overrides, then `resolveChannelPermissions` in `@7chat/permissions`. The owner short-circuits to every bit. A private channel is a channel override that denies `ViewChannel` and `SendMessages` on the default role. `PermissionsGuard` is still on `GET /api/v1/auth/me` and still does not grant bits by itself. There is no client-supplied permission bitmask. Role edits send permission names, and a non-owner cannot grant a bit they do not have or the administrator bit.

## HTTP layout

Global prefix `api/v1`. Swagger UI at `/api/docs` when enabled. Zod pipes validate auth bodies. An exception filter returns `{ statusCode, error, message, issues? }` and does not leak stack traces in production.

## Web UI

The Vite config resolves `@7chat/sdk`, `@7chat/validation`, `@7chat/types`, and `@7chat/ui` to TypeScript source. Those packages also emit CommonJS for the Nest API. Loading that CommonJS from Vite's dev server failed named exports, so the web app does not import `packages/*/dist`.

Dark theme is the default (`class="dark"` plus tokens in `@7chat/ui/tokens.css`). Light tokens are on `:root`. The theme control also offers AMOLED black, a teal neon accent, high contrast, a custom accent, and the system color scheme. The choice is stored on this browser and the dialog previews it before Apply. The shell is a community rail, a channel or conversation column, the message or friends pane, and a member list on wide screens. On a narrow viewport the rail and sidebar sit in a drawer. The member list does too. There are no fake message transcripts. Markdown is rendered by `renderMarkdown` in `@7chat/ui`, which escapes HTML in the source before it emits any tags.

The mark is an original seven-sided shape with a geometric 7. Accent color is brass on ink, not a purple chat-app clone.

## Data model

`User.staff` is server-assigned. `EmailVerificationToken` and `PasswordResetToken` store SHA-256 hashes. `OutboundEmail` is the queue payload's body. The API inserts a row and adds a BullMQ job named `7chat-mail`. The worker marks `sentAt` after the transport accepts it. `SMTP_URL` selects SMTP. An empty value selects the outbox transport, which does not open a network connection to an inbox. `TotpCredential` and `WebAuthnCredential` are still unused. TOTP and WebAuthn routes return 501.

## Compose profiles

`docker compose up` starts Postgres, Redis, the API image, the worker, and the web image. Profile `realtime` starts the LiveKit server in `infrastructure/livekit`. Profile `observability` starts Prometheus and Grafana against `GET /api/v1/metrics`. Profile `turn` still runs an Alpine echo container. It is not TURN. `docker-compose.production.yml` is a separate TLS stack. It does not publish Postgres or Redis, and its edge returns 404 for the metrics path.

The web build emits `sw.js` and `shell-manifest.json`. The worker caches the shell and does not cache `/api` or `/socket.io`. Registration runs in production builds only. Web push is not part of that worker.

## Why this shape

A modular monolith keeps auth and the future message module in one deployable until traffic says otherwise. The gateway and worker are separate packages now so those processes do not get bolted onto the request thread later. Permissions are server-side from the first PR so message routes cannot grow a client-trusted role string.
