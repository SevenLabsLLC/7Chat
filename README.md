# 7Chat

7Chat is Seven Labs' real-time communications platform. Milestone 7 hardens the Milestone 6 product: security headers, process metrics, backups, an installable shell, and a production-shaped Compose file. It does not deploy to a live host. The Android app signs in and uses text channels. Voice on a device is not in that app.

## What works

- Register with email, username, and password. Passwords are hashed with Argon2id.
- Log in with email or username. Log out. `GET /api/v1/auth/me` reads the session.
- Optional local sign-in with Seven Labs ID. It is off until `OIDC_ENABLED=true`. The password form stays. See [Seven Labs ID sign-in](#seven-labs-id-sign-in-local) below.
- Web sessions use an httpOnly cookie. The same session is a bearer token. The Android app stores it in encrypted platform storage and sends it on later calls.
- Server-side validation (Zod), a CORS allowlist, and a rate limit on auth routes.
- PostgreSQL via Prisma. Redis is used for rate limits, presence, and the mail queue when it is up.
- OpenAPI document at `/api/docs` outside production, unless `ENABLE_SWAGGER` overrides that.
- Web app: sign in, register, and a working shell. You can create a community, add a text, forum, or voice channel, send a message, attach a file, react, start a thread, search, vote in a poll, bookmark a message, and open a direct message. Ctrl+K (⌘K on a Mac) jumps to a community, channel, or conversation you can already open. You can queue an email verification message and reset a password from a link in that message. In a voice channel or a direct or group call you can join, leave, mute, deafen, use a camera, and share a screen when LiveKit is reachable. The message list is virtualized and pages with a cursor. Dark is the default theme. Light, AMOLED, neon, and high contrast are in the theme control, along with the system color scheme and a custom accent. The choice is saved on this browser. A narrow window uses a drawer.
- Staff app at `apps/admin` (port 5174): a staff account can list recent users and communities, revoke sessions, read the report queue, and read a cross-community audit list. Staff is a server flag. TOTP is not implemented, so this app does not use admin MFA.
- Community moderation for members with `ModerateMembers`: warn, timeout until a timestamp, kick, ban with a reason, unban, and decide one ban appeal. Accepting an appeal lifts the ban. A timed-out member cannot send in that community. Slow mode is seconds between messages on a text channel. A community keyword list blocks a matching message and writes an audit row. This is not machine-learning moderation.
- A member can read their own warnings and file a report on a message or a user. Members with `ViewAuditLog` can read that community's audit log. Owners cannot be kicked or banned by a non-owner. A member cannot assign a role that grants a permission they do not already hold.
- Bots: a signed-in person creates a bot, receives a token once, and a community manager installs it. The bot sends `Authorization: Bot` and uses the default member role. Incoming webhooks post into a text channel. Slash commands are read by the bot from the API. The developer page is in the web app. 7Chat does not call a URL you host.
- Mail worker: `pnpm --filter @7chat/worker dev` consumes the BullMQ queue.
- The production web build is installable. Its service worker caches the shell and leaves `/api` and `/socket.io` on the network. It does not store message text. `GET /api/v1/metrics` is process-local Prometheus text. `docker compose --profile observability up` runs Prometheus and Grafana. `infrastructure/scripts/backup-postgres.sh` dumps Postgres.
- Browser alerts: the notifications page can allow alerts for mentions and direct messages while that tab is hidden. Mute and Do not disturb apply. Quiet hours are not applied. This uses the Notification API in the page. It is not web push.
- Avatar, banner, community icon, and community banner can be uploaded from a file picker. Older `http(s)` URLs still render. Uploaded images are re-encoded to WebP and are not scanned for malware.

## What does not work yet

TOTP and WebAuthn still return 501. Message attachments use local disk unless S3 is configured, and they are not scanned for malware. Search is Postgres full-text. In-app notifications do not send email or web push. A hidden tab can show a local alert for a mention or direct message after you turn it on from the notifications page. The service worker does not cache API responses, does not store message text, and does not deliver push. Without `SMTP_URL`, verification and reset messages stay in the outbox and are not sent to an inbox. There is no TURN and no end-to-end encryption. LiveKit tokens are minted by the API, and a room connects only when the LiveKit server in the `realtime` profile is reachable. Socket.IO runs inside the API process. `apps/gateway` still prints a status and exits. The Android app registers, signs in with the password form, and sends and reads text-channel messages. It does not use Seven Labs ID. Voice, forums, direct messages, and a store release are not in that app. No emulator system image is installed. The keyword list is not a machine-learning moderator, and reports are a queue rather than a trust-and-safety case system. Bots do not receive an outgoing HTTP callback, and there is no public bot directory. Grafana does not ship logs. Seven Labs ID sign-in is a local flag, not a login change on https://chat.seven-labs.com. See [ROADMAP.md](ROADMAP.md).

## Workspace

pnpm workspaces. The choice is explained in [ARCHITECTURE.md](ARCHITECTURE.md).

```text
apps/web        Vite + React + Tailwind + shadcn-style UI
apps/api        NestJS + Prisma
apps/gateway    Scale-out seam. Socket.IO is served by the API; this process still exits
apps/worker     BullMQ mail consumer
apps/admin      Staff UI for accounts, communities, session revoke, reports, and the audit list
apps/android    Compose device UI and JVM bearer client. Text channels. No device voice
packages/*      types, validation, config, permissions, ui tokens, sdk, mail
```

## Local API and web

Requirements: Node.js 22, pnpm 10, PostgreSQL 16, Redis 7.

```bash
cp .env.example .env
pnpm install
pnpm db:migrate
pnpm dev
```

- Web: http://localhost:5173
- API: http://localhost:3001/api/v1/health
- OpenAPI: http://localhost:3001/api/docs

The Vite server proxies `/api` to the API so the session cookie is first-party. `pnpm dev` builds shared packages first.

## Seven Labs ID sign-in (local)

Password login is unchanged while `OIDC_ENABLED` is false, which is the default. Turning the flag on adds a **Sign in with Seven Labs ID** link on the web sign-in page. The API then uses Keycloak's authorization code flow with S256 PKCE (`openid-client`). The browser is sent to Seven Labs ID. Keycloak redirects back to this app. The API exchanges the code and sets the existing `7chat_session` cookie. Keycloak tokens stay on the server. The Keycloak session cookie stays on the identity host. 7Chat does not read it.

A Seven Labs account does not create a 7Chat user, set `staff`, or join a community. The first successful sign-in stores Keycloak's `sub` on the 7Chat user whose email matches the verified email. Later sign-ins use that subject. Messages, memberships, and the password hash stay on that row. If no 7Chat user has that email, the sign-in stops and the password form still works. Register with that email first. Bot accounts are rejected. Realm roles are ignored.

The staff app and the Android app keep the password form. Leave `VITE_API_BASE_URL` empty so the sign-in navigation and the session cookie stay on the web origin.

This does not register a client on https://id.seven-labs.com and it does not change https://chat.seven-labs.com.

### Run it

1. Start Seven Labs ID from the `7id` repository (`docker compose up --build --wait`) and open http://localhost:8080. Use `localhost`, not `127.0.0.1`.
2. Register public client `7chat` at http://localhost:8080/manage as the local operator. Standard flow, S256 PKCE, no client roles. Redirect URIs, exact:

   - `http://localhost:5173/api/v1/auth/oidc/callback`
   - `http://127.0.0.1:5173/api/v1/auth/oidc/callback`

   A fresh Keycloak volume does not include this client. The local operator can add it. No roles are required, and none should be added for 7Chat access.
3. Create a Seven Labs account and verify the email in Mailpit (http://127.0.0.1:8025), or use the local operator account from the 7id README. The operator role does not make that person a 7Chat staff user.
4. In 7Chat, register the same email with the existing form.
5. In `.env`:

```bash
OIDC_ENABLED=true
OIDC_ISSUER=http://localhost:8080/realms/sevenlabs
OIDC_CLIENT_ID=7chat
OIDC_REDIRECT_URI=http://localhost:5173/api/v1/auth/oidc/callback
```

6. `pnpm dev`, then open http://localhost:5173/sign-in. Use **Sign in with Seven Labs ID**. You land in the 7Chat account that already had that email.

### Roll back

Set `OIDC_ENABLED=false` and restart the API. The button goes away. Sign in with email or username and the existing password. `oidcSubject` can stay on the user row. It is not read while the flag is off. Password hashes are not replaced by the OpenID Connect sign-in.

## Docker Compose

Default stack: PostgreSQL, Redis, API, worker, and web. `docker compose --profile realtime up` also starts LiveKit. `docker compose --profile observability up` starts Prometheus and Grafana. The TURN profile still prints a notice. `docker-compose.production.yml` is a TLS stack and is not a live deploy. See [DEPLOYMENT.md](DEPLOYMENT.md).

```bash
docker compose up --build
```

This does not delete host data. `infrastructure/scripts/dev-down.sh` runs `docker compose down` without removing volumes.

`docker compose config` can be used to check the file. This environment had no Docker daemon, and host PostgreSQL already owned port 5432, so the stack was not started here. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Tests

```bash
pnpm typecheck
pnpm test
```

`pnpm test` needs `DATABASE_URL` and a reachable Postgres. Redis is used when it is up; auth rate limits fall back to the API process if it is not. Playwright is configured under `tests/e2e` and is not run here because browsers are not installed.

Android unit checks need the Android SDK and a `local.properties` `sdk.dir`:

```bash
cd apps/android
./gradlew :client:test :app:testDebugUnitTest
```

## Further reading

[ARCHITECTURE.md](ARCHITECTURE.md) · [SECURITY.md](SECURITY.md) · [API.md](API.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md)
