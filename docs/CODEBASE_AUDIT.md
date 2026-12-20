# Codebase audit

This audit describes the 7Chat tree after Phase 1. The product name is 7Chat by Seven Labs LLC. It is a modular monolith. Accounts, communities, messages, permissions, uploads, and settings that already worked were left in place.

Nothing in this document is a deploy. Messages are stored in Postgres in the clear. Uploaded files stay `not_scanned`.

## Repository shape

| Path | What it is |
| --- | --- |
| `apps/api` | NestJS HTTP API, Prisma, Socket.IO, LiveKit token minting |
| `apps/web` | Vite React client |
| `apps/admin` | Staff UI on port 5174 |
| `apps/worker` | BullMQ mail consumer |
| `apps/gateway` | Prints a status and exits. Realtime lives in the API |
| `apps/android` | Compose UI and JVM bearer client. Text channels only |
| `packages/*` | `types`, `validation`, `config`, `permissions`, `ui`, `sdk`, `mail` |
| `infrastructure/` | Compose, Dockerfiles, nginx, LiveKit config, monitoring, backup scripts |
| Root docs | `README.md`, `ROADMAP.md`, `ARCHITECTURE.md`, `SECURITY.md`, `DEPLOYMENT.md`, `API.md` |

pnpm workspace. Node 22. There is no ESLint or Prettier script in the root `package.json`. CI runs `pnpm typecheck` and `pnpm test`.

## Baseline on this branch, before Phase 1 edits

Commands ran on 20 Dec 2026 against `origin/main` at `00c7929`, with local PostgreSQL 16 and Redis 7.

| Command | Result |
| --- | --- |
| `pnpm typecheck` | Passed. Exit 0. All workspace `typecheck` scripts completed |
| `pnpm test` | Passed. Exit 0. **174 passed, 0 failed** |
| Lint | The repository has no lint script. None was invented |

`pnpm test` counts from that run:

| Package | Tests |
| --- | --- |
| `@7chat/permissions` | 7 passed |
| `@7chat/ui` | 12 passed |
| `@7chat/config` | 9 passed |
| `@7chat/mail` | 3 passed |
| `@7chat/validation` | 4 passed |
| `@7chat/sdk` | 4 passed |
| `@7chat/api` | 82 passed (26 files) |
| `@7chat/web` | 53 passed (14 files) |
| **Total** | **174 passed, 0 failed** |

`@7chat/admin`, `@7chat/worker`, and `@7chat/gateway` have no `test` script. Android Gradle tests were not part of `pnpm test` and were not run. Playwright is skipped.

## What the product already does

See [ROADMAP.md](../ROADMAP.md) and [AGENTS.md](../AGENTS.md). In short: register and login, cookie and bearer sessions, profiles, friends, communities, roles, text and forum channels, direct and group messages, attachments, reactions, threads, Postgres search, notifications, polls, bookmarks, mail, staff admin, moderation, bots, webhooks, slash commands, LiveKit tokens, and the web shell.

Not implemented, even where a stub exists: TOTP, WebAuthn, malware scanning, web push, TURN, a real gateway process, Android voice/forums/DMs/sockets, outgoing bot callbacks, and end-to-end encryption.

## Problems found in Phase 1

HTTP already refused a private-channel read without `ViewChannel`. Socket.IO did not. On connect, every membership joined `community:{id}`. Message, reaction, poll, thread, and webhook events were emitted to that community room. A member who could not open the private channel still received the payload on the socket.

The same community-room fanout meant a kicked or banned member who stayed connected could keep receiving later channel events until they reconnected.

Logout, password reset, and staff session revoke marked the session row revoked. An already-open socket kept working until the client closed it. The 30-second pulse only refreshed presence.

Email verification and password reset confirmed a token, then marked it used. Two concurrent confirms could both pass the first read.

Invite join checked `maxUses` and later incremented `useCount`. Two joins could both pass a last remaining use.

Those items were fixed in this branch. Tests are in `apps/api/test/phase1.integration.spec.ts`.

## After Phase 1

| Command | Result |
| --- | --- |
| `pnpm typecheck` | Passed. Exit 0 |
| `pnpm test` | Passed. Exit 0. **179 passed, 0 failed** |
| Lint | Still no lint script |

The extra five tests are the Phase 1 integration cases. `@7chat/api` went from 82 to 87 passed.

## What this audit did not rewrite

Account, community, message, permission, upload, and settings flows were not replaced. The UI overhaul, server folders, voice/TURN, desktop apps, and payments were not started.

## Related documents

- [ARCHITECTURE.md](ARCHITECTURE.md)
- [SECURITY_AUDIT.md](SECURITY_AUDIT.md)
- [TESTING.md](TESTING.md)
- [DISCORD_FEATURE_PARITY.md](DISCORD_FEATURE_PARITY.md)
- [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)
