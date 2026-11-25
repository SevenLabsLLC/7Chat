# 7Chat

7Chat is Seven Labs' real-time communications platform. Milestone 3 adds email verification, password reset, a staff admin app, and a tested bearer client on top of communities and text. Voice, video, moderation, bots, and an Android device app are not built yet.

## What works

- Register with email, username, and password. Passwords are hashed with Argon2id.
- Log in with email or username. Log out. `GET /api/v1/auth/me` reads the session.
- Web sessions use an httpOnly cookie. The same session is a bearer token. The JVM client in `apps/android` sends it.
- Server-side validation (Zod), a CORS allowlist, and a rate limit on auth routes.
- PostgreSQL via Prisma. Redis is used for rate limits, presence, and the mail queue when it is up.
- OpenAPI document at `/api/docs` outside production, unless `ENABLE_SWAGGER` overrides that.
- Web app: sign in, register, communities, text, and direct messages. You can queue an email verification message and reset a password from a link in that message.
- Staff app at `apps/admin` (port 5174): a staff account can list users and communities and revoke sessions.
- Mail worker: `pnpm --filter @7chat/worker dev` consumes the BullMQ queue.

## What does not work yet

TOTP and WebAuthn still return 501. Avatar and banner values are `http(s)` URLs. `POST /api/v1/users/me/media` returns 501 because object storage upload is not implemented. Without `SMTP_URL`, verification and reset messages stay in the outbox and are not sent to an inbox. There is no LiveKit, no TURN, and no end-to-end encryption. Socket.IO runs inside the API process. `apps/gateway` still prints a status and exits. `apps/android` is a JVM bearer client with tests, not an installed app. See [ROADMAP.md](ROADMAP.md).

## Workspace

pnpm workspaces. The choice is explained in [ARCHITECTURE.md](ARCHITECTURE.md).

```text
apps/web        Vite + React + Tailwind + shadcn-style UI
apps/api        NestJS + Prisma
apps/gateway    Scale-out seam. Socket.IO is served by the API in Milestone 2; this process still exits
apps/worker     BullMQ mail consumer
apps/admin      Staff UI for accounts, communities, and session revoke
apps/android    JVM bearer client. No Android device UI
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

## Docker Compose

Default stack: PostgreSQL, Redis, API, and web. LiveKit, TURN, and monitoring are profiles that print a notice and are not real services.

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
