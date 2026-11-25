# 7Chat

7Chat is Seven Labs' real-time communications platform. Milestone 4 adds LiveKit voice and video on top of communities, text, and the Milestone 3 message features. Moderation, bots, the admin dashboard, and the Android app are not built yet.

## What works

- Register with email, username, and password. Passwords are hashed with Argon2id.
- Log in with email or username. Log out. `GET /api/v1/auth/me` reads the session.
- Web sessions use an httpOnly cookie. The same session is also a bearer token for a future Android client.
- Server-side validation (Zod), a CORS allowlist, and a rate limit on auth routes.
- PostgreSQL via Prisma. Redis is connected and used for auth rate limits when it is up.
- OpenAPI document at `/api/docs` outside production, unless `ENABLE_SWAGGER` overrides that.
- Web app: sign in, register, and a working shell. You can create a community, add a text, forum, or voice channel, send a message, attach a file, react, start a thread, search, vote in a poll, bookmark a message, and open a direct message. In a voice channel or a direct or group call you can join, leave, mute, deafen, use a camera, and share a screen when LiveKit is reachable. The message list is virtualized and pages with a cursor. Dark is the default theme. Light still works. A narrow window uses a drawer.

## What does not work yet

Email verification, password reset, TOTP, and WebAuthn have database tables and 501 routes only. Avatar and banner values are `http(s)` URLs. `POST /api/v1/users/me/media` returns 501 because profile image upload is not implemented. Message attachments use local disk unless S3 is configured, and they are not scanned for malware. Search is Postgres full-text. In-app notifications do not send email or browser push. There is no BullMQ worker and no TURN. LiveKit tokens are minted by the API, and a room connects only when the LiveKit server in the `realtime` profile is reachable. Media is not end-to-end encrypted. Socket.IO runs inside the API process. `apps/gateway` still prints a status and exits. See [ROADMAP.md](ROADMAP.md).

## Workspace

pnpm workspaces. The choice is explained in [ARCHITECTURE.md](ARCHITECTURE.md).

```text
apps/web        Vite + React + Tailwind + shadcn-style UI
apps/api        NestJS + Prisma
apps/gateway    Scale-out seam. Socket.IO is served by the API; this process still exits
apps/worker     BullMQ scaffold (prints status and exits)
apps/admin      package placeholder, no UI
apps/android    README only
packages/*      types, validation, config, permissions, ui tokens, sdk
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

## Docker Compose

Default stack: PostgreSQL, Redis, API, and web. `docker compose --profile realtime up` also starts LiveKit. TURN and monitoring profiles still print a notice and are not real services.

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

## Further reading

[ARCHITECTURE.md](ARCHITECTURE.md) · [SECURITY.md](SECURITY.md) · [API.md](API.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md)
