# Roadmap

Status below describes the code in this repository. Milestone 1 records what that release shipped. Milestone 2 is the current product. A checked item is in the tree. Unchecked items are not built.

## Milestone 1 — Foundation

Status: complete for the items checked here. Verification commands and results are in the pull request.

- [x] pnpm workspace monorepo (`apps/*`, `packages/*`, `infrastructure/`, docs, Compose)
- [x] NestJS API with Prisma, PostgreSQL, and a Redis client
- [x] Register, login, logout, current user
- [x] Argon2id password hashing
- [x] httpOnly session cookie for the web app, plus a bearer token on the same server-side session
- [x] Zod validation on auth bodies
- [x] CORS allowlist and an auth rate-limit hook
- [x] Server-side permission bits and a guard. Community roles that assign those bits arrived in Milestone 2
- [x] OpenAPI/Swagger for the routes that exist
- [x] Web sign-in, register, and authenticated shell. Message views arrived in Milestone 2
- [x] Shared packages used by the API, web, gateway, and worker
- [x] Unit tests for validation, hashing, and permissions; API integration test for register and login
- [x] GitHub Actions typecheck and test workflow
- [x] Playwright config scaffold only (browsers not installed, spec skipped, CI does not run it)
- [x] Email verification, password reset, TOTP, and WebAuthn: Prisma models, TypeScript interfaces, and HTTP 501 routes. Flows are not implemented
- [x] Gateway and worker scaffolds that exit after printing their status. The API depends on Socket.IO as of Milestone 2. BullMQ is still not a dependency
- [x] Docker Compose definition for Postgres, Redis, API, and web. Planned LiveKit, TURN, and monitoring profiles are notices, not products

## Milestone 2 — Communities and text

Status: the items below are implemented and covered by tests that were run, or by a browser pass of the main web path. Unchecked items in later sections are not built.

- [x] Profiles: display name, bio, status preference (online, idle, dnd, offline), custom status, optional pronouns, accent color. Avatar and banner are URL fields. `POST /api/v1/users/me/media` returns 501. Object storage upload does not work
- [x] Friends: request, accept, decline, cancel, remove, block, and mutual friends for two users
- [x] Communities: create, icon and banner URL fields, public or private, invite create / revoke / join, categories, text channels, leave, owner stored on the community. Discovery is a list of public communities
- [x] Permissions: owner bypass, default member role, custom roles, explicit allow and deny, channel overrides. Enforced on the server for reads and writes. A member without access cannot read or post in a private channel and cannot manage roles
- [x] Text: send, edit, delete, reply, cursor pagination, mention records. Markdown is stored as source. The web renderer escapes raw HTML before it adds any tags
- [x] Typing indicators and message create / update / delete events on an authenticated Socket.IO connection in the API process
- [x] Read state and unread counts per channel and per direct or group conversation
- [x] Direct messages and group conversations use the same message model. Membership is checked on read and write. A block stops a direct message
- [x] Presence stored in Redis from the socket connection and shown in the member list. A dropped socket keeps the previous status for 20 seconds so a reconnect does not flicker offline. If Redis is down, presence is process-local
- [x] Web navigation: community rail, channel sidebar, virtualized message list with cursor pages, composer, member list, friends, direct messages. Dark theme is the default. Light theme still works. Below the `lg` breakpoint the rail and sidebar are a drawer, not a squeezed desktop layout
- [x] `apps/gateway` stays a stub. Realtime is in the NestJS process so the socket uses the same session and permission checks as HTTP. The gateway package is the later fanout seam, not a second server

Not in Milestone 2, and not claimed: attachments, reactions, threads, search, forums, polls, bookmarks, voice, video, LiveKit, moderation actions, bots, the admin dashboard, Android, email verification, TOTP, WebAuthn, object-storage upload, and end-to-end encryption.

## Milestone 3 — Clients beyond the shell

Not started.

- Android app using the bearer session
- Admin app for staff operations
- Email delivery worker (verification and password reset) on BullMQ

## Later, not designed in this milestone

- Voice and video (LiveKit) and TURN
- Moderation product features
- Bots and a public API for them
- Search (Meilisearch or similar)
- PWA offline shell
- End-to-end encryption is not claimed. Message text is stored in Postgres in the clear.

## Explicitly still out of scope

Voice, video, moderation tools, bots, admin screens, an Android binary, and a service worker.
