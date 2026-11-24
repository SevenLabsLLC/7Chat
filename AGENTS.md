# Agents

Read this before changing 7Chat. The product name is 7Chat. Do not copy another chat product's branding, assets, or source.

## Milestone 1 is the whole product right now

Implemented and tested when CI is green:

- Account register, login, logout, and `GET /api/v1/auth/me`
- Argon2id hashes, httpOnly cookie sessions, bearer token for the same session
- Zod validation, CORS allowlist, auth rate limit
- Permission bit helper and `PermissionsGuard` (no roles grant bits yet)
- Web sign-in, register, and empty shell

Not implemented, even if a file or route exists:

- Email verification, password reset, TOTP, WebAuthn (schema, interfaces, HTTP 501)
- Socket.IO (`apps/gateway` prints a status and exits)
- BullMQ (`apps/worker` prints a status and exits)
- Admin UI, Android app, LiveKit, TURN, Grafana
- Messages, communities, voice, moderation, bots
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
