# Agents

Read this before changing 7Chat. The product name is 7Chat. Do not copy another chat product's branding, assets, or source.

## What the product is right now

Implemented when the tests are green:

- Account register, login, logout, and `GET /api/v1/auth/me`
- Argon2id hashes, httpOnly cookie sessions, bearer token for the same session
- Profiles, friends, communities, roles, channel overrides, text, forum channels, direct messages, and group conversations
- Attachments (local disk, or S3 when configured), reactions, threads, Postgres message search, in-app notifications, polls, bookmarks, pinned messages, jump-to-message, and mark unread
- Email verification and password reset through BullMQ and `apps/worker`
- Staff admin routes and `apps/admin`, including the report queue and cross-community audit list
- Warnings, timeouts, kicks, bans, unbans, one appeal per ban, text-channel slow mode, a community keyword list, message and user reports, and an audit log. Keyword matching is a list, not a machine-learning moderator
- Android app in `apps/android`: register, sign in, encrypted bearer storage, and text channels. The JVM client tests cover the HTTP calls. Voice, forums, and direct messages are not in that app. No emulator system image is installed
- Socket.IO in `apps/api`, authenticated with the same session. Presence in Redis
- Zod validation, CORS allowlist, auth, message, upload, search, and voice-token rate limits
- Web rail, channels, messages, friends, direct messages, and the Milestone 3 controls. Phase 2 adds browser-only community folders, desktop collapse for the channel and people lists, a user settings page, context menus, and shortcuts for actions that already existed
- LiveKit room tokens for voice channels and direct or group calls. The web client joins, mutes, deafens, toggles camera and screen share, and shows LiveKit connection state. The API secret stays on the server. TURN is not configured
- Bot accounts and bot tokens, incoming webhooks, and slash commands. Bots poll the API. The API does not call a URL the bot owner supplies. The web app has a developer portal
- A web app manifest and a service worker that caches the shell. It does not cache API responses, does not store message text, and does not deliver web push
- Browser Notification API alerts for mentions and direct messages while a signed-in tab is hidden. The notifications page is the only permission prompt. Per-conversation mute and a profile status of `dnd` suppress them. This is not web push
- `GET /api/v1/metrics`, Prometheus, and Grafana in the `observability` profile. Logs are not shipped
- `backup-postgres.sh` and `restore-postgres.sh`. Redis is not the backup
- `docker-compose.production.yml` for a TLS host you run. It is not a live deploy

Not implemented, even if a file or route exists:

- TOTP and WebAuthn (HTTP 501). Email verification and password reset are implemented
- Android voice, forums, direct messages, live socket updates, and a store release. The device UI is text channels. No emulator system image is installed
- Profile and community image upload. Avatar, banner, icon, and community banner can be uploaded files. Older `http(s)` URL values still render. Message attachments are a different route. Uploaded images are not malware-scanned
- Malware scanning. Attachment rows record `not_scanned`. Do not claim a file was scanned
- Web push, notification email, and quiet-hour enforcement. The preference fields exist and are not applied. A hidden tab can show a local notification; the service worker does not subscribe to push and does not store message text
- A separate gateway process (`apps/gateway` prints a status and exits)
- TURN. Grafana in the observability profile is a local dashboard, not an alert system
- Outgoing bot callbacks, a public bot directory, and typed slash-command options. Community moderation is implemented. The keyword list is not machine-learning moderation, and reports are not a trust-and-safety case system
- End-to-end encryption. Do not add copy that claims it

If you add a feature, update [ROADMAP.md](ROADMAP.md) and [API.md](API.md) to match what a request actually does.

## Commands

```bash
pnpm install
pnpm db:migrate
pnpm typecheck
pnpm test
pnpm dev
```

Node 22. pnpm only. `pnpm test` needs Postgres. Redis should be running; the API still boots without it and says so in the log.

Playwright is not part of the definition of done until browsers are installed and the skipped spec is replaced with a run you executed.

## Layout

Keep HTTP account logic in `apps/api`. Keep request and form schemas in `packages/validation`. Do not trust the browser for authorization. Session cookies stay `HttpOnly`. Do not store session tokens in `localStorage`.

## Docker

`docker compose up` is the dev stack. Do not add `down -v` to the default scripts. Do not start a fake LiveKit and describe it as voice.
