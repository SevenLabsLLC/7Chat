# Architecture

7Chat Milestone 1 is a modular monolith for accounts, plus a web client. Realtime delivery is a separate process later. It is not a stub that pretends to chat.

## Package manager

pnpm workspaces (`pnpm-workspace.yaml`). npm workspaces would also link packages, and we did not need that extra layer of tooling.

pnpm is the better fit for a long-lived monorepo:

- The content-addressable store keeps installs small as apps are added.
- The default isolated `node_modules` layout rejects phantom dependencies. That matters once `apps/api`, `apps/gateway`, and `apps/web` depend on different subsets of `packages/*`.
- The `workspace:*` protocol makes internal packages explicit.
- CI uses `pnpm/action-setup` with the version pinned in `packageManager`.

## Processes

| Process | Milestone 1 | Later |
| --- | --- | --- |
| `apps/api` | NestJS HTTP API. Auth, health, OpenAPI | Communities, messages, authorization on those resources |
| `apps/web` | Vite React UI | Channel views that read real data |
| `apps/gateway` | Exits after printing scaffold status | Socket.IO fanout. Not started |
| `apps/worker` | Exits after printing scaffold status | BullMQ consumers. Not started |
| `apps/admin` | No application code | Staff UI |
| `apps/android` | README only | Bearer-token client |

PostgreSQL is the system of record. Redis holds auth rate-limit counters when it is reachable. Sessions themselves are rows in Postgres, so a Redis restart does not sign people out. If Redis is down, the API logs a warning and counts limits in process memory. That fallback is weaker (not shared across instances) and is called out in [SECURITY.md](SECURITY.md).

## Shared packages

| Package | Role |
| --- | --- |
| `@7chat/types` | Response shapes shared by the API, SDK, gateway, and worker |
| `@7chat/validation` | Zod schemas for register and login. The API pipe and the web forms both use them |
| `@7chat/config` | `parseApiEnv` for the API process |
| `@7chat/permissions` | Bigint permission bits, `hasPermission`, `assertPermission`. The API `PermissionsGuard` calls `checkPermission` |
| `@7chat/ui` | Brand name, heptagon mark paths, and `tokens.css` for dark and light themes |
| `@7chat/sdk` | `SevenChatClient` for register, login, logout, and me. Sends cookies and an optional bearer token |

Packages compile to CommonJS so the Nest API can `require` them. Vite consumes that build.

## Auth for two clients

One server-side session row. The raw token is 32 random bytes, stored only as SHA-256.

- Web: `Set-Cookie` with `HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` when `COOKIE_SECURE=true` or when that flag is `auto` and `NODE_ENV=production`. The Vite dev server and the Compose web nginx proxy `/api` on the same origin so the browser will store and send the cookie. The web app does not write the token into `localStorage`.
- Android (later): register and login JSON include `sessionToken`. `Authorization: Bearer` resolves the same hash. Milestone 1 implements this path and tests it. The Android directory is still only a README.

Logout revokes the session row and clears the cookie. A revoked token fails both cookie and bearer calls.

## Authorization

`AuthGuard` loads the user from the session and sets `request.permissions` on the server. Milestone 1 always sets `0n` because communities and roles do not exist. `PermissionsGuard` reads `@RequirePermissions(...)` metadata and calls `@7chat/permissions`. `GET /api/v1/auth/me` runs both guards. The route declares no required bits, so any signed-in user passes. A future route must attach `AuthGuard` before `PermissionsGuard` so the bits exist before the check. There is no client-supplied permission field.

## HTTP layout

Global prefix `api/v1`. Swagger UI at `/api/docs` when enabled. Zod pipes validate auth bodies. An exception filter returns `{ statusCode, error, message, issues? }` and does not leak stack traces in production.

## Web UI

The Vite config resolves `@7chat/sdk`, `@7chat/validation`, `@7chat/types`, and `@7chat/ui` to TypeScript source. Those packages also emit CommonJS for the Nest API. Loading that CommonJS from Vite's dev server failed named exports, so the web app does not import `packages/*/dist`.

Dark theme is the default (`class="dark"` plus tokens in `@7chat/ui/tokens.css`). Light tokens are on `:root` and a toggle switches the class. The shell is a three-region layout: a narrow community rail, a channel column, and a main account panel. On a narrow viewport the rail and channel column sit in a drawer. There are no fake messages or fake servers.

The mark is an original seven-sided shape with a geometric 7. Accent color is brass on ink, not a purple chat-app clone.

## Data model

`User` and `Session` are used. `EmailVerificationToken`, `PasswordResetToken`, `TotpCredential`, and `WebAuthnCredential` are migrated so later flows have a place to write. No Milestone 1 code inserts those rows. Interfaces live in `apps/api/src/auth/future-factors.ts` and are not called.

## Compose profiles

`docker compose up` starts Postgres, Redis, the API image, and the web image. Profiles `realtime`, `turn`, and `observability` run Alpine echo containers so the names exist without claiming LiveKit, TURN, or Grafana are installed.

## Why this shape

A modular monolith keeps auth and the future message module in one deployable until traffic says otherwise. The gateway and worker are separate packages now so those processes do not get bolted onto the request thread later. Permissions are server-side from the first PR so message routes cannot grow a client-trusted role string.
