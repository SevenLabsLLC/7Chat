# Architecture

7Chat is a modular monolith. The root [ARCHITECTURE.md](../ARCHITECTURE.md) is the same description. This file is the copy under `docs/` for the Phase 1 audit.

Accounts, communities, messages, attachments, search, moderation, bots, and Socket.IO live in `apps/api`. `apps/gateway` prints a status and exits.

## Processes

| Process | What the code does now |
| --- | --- |
| `apps/api` | NestJS HTTP under `/api/v1`, plus Socket.IO at `/socket.io` |
| `apps/web` | Vite React UI. Session stays in the httpOnly cookie |
| `apps/admin` | Staff UI. Staff is a server flag. TOTP is not implemented |
| `apps/worker` | BullMQ consumer for verification and password-reset mail |
| `apps/gateway` | Exits after printing that realtime lives in the API |
| `apps/android` | Register, sign in, encrypted bearer storage, text channels |

PostgreSQL is the system of record, including sessions, messages, attachment metadata, search vectors, voice join rows, moderation rows, and bot rows. Redis holds rate-limit counters and presence when it is reachable. If Redis is down, the API logs a warning and keeps rate limits and presence in process memory unless `RATE_LIMIT_REQUIRE_REDIS=true`.

Uploads go to `UPLOAD_DIR` when `STORAGE_DRIVER=local`. `STORAGE_DRIVER=s3` uses the configured bucket. Profile and community images are re-encoded to WebP. Message search is Postgres full-text. Meilisearch is not running.

## Auth

One server-side session row. The raw token is 32 random bytes, stored as SHA-256.

- Web: `7chat_session` cookie, `HttpOnly`, `SameSite=Lax`, `Secure` when configured.
- Bearer clients: register and login JSON include `sessionToken`. The Android app stores that token in encrypted platform storage.
- Optional Seven Labs ID: `OIDC_ENABLED`. Authorization code with S256 PKCE. Password login stays available. An unknown email does not create a 7Chat user.

Logout revokes the session and disconnects sockets that used that token. Password reset and staff revoke disconnect every socket for that account.

## Authorization

Community and channel routes call `AccessService`. The owner receives every bit. A private channel denies `ViewChannel` and `SendMessages` on the default role. The browser cannot send a permission bitmask.

Live message events follow the same read rule. After Phase 1 they go to `user:{id}` rooms of people who can read the conversation. They are not broadcast to `community:{id}`. Community rooms still carry presence.

## HTTP and validation

Global prefix `api/v1`. Zod pipes validate bodies. CORS allows only `CORS_ORIGINS`. Helmet is on. The exception filter does not leak stack traces in production.

## Realtime

The handshake accepts the same session as HTTP. Bearer wins over the cookie. Typing requires a write check and a `conversation:join`. Presence uses Redis, with a 20-second grace after the last socket drops.

## Clients

The web shell is a community rail, channel list, message pane, and member list. Dark is the default theme. Markdown is escaped before tags are added. The Android app does not use Socket.IO.

## What this shape is not

There is no separate fanout process, no TURN server, no malware scanner, and no end-to-end encryption. `docker-compose.production.yml` is a TLS Compose file for a host you run. It is not a live deploy.
