# Roadmap

Status below describes the code in this repository. A checked Milestone 1 item is implemented and covered by a test that was run, or it is a document/config artifact that exists in the tree. Unchecked items are not built.

## Milestone 1 — Foundation

Status: complete for the items checked here. Verification commands and results are in the pull request.

- [x] pnpm workspace monorepo (`apps/*`, `packages/*`, `infrastructure/`, docs, Compose)
- [x] NestJS API with Prisma, PostgreSQL, and a Redis client
- [x] Register, login, logout, current user
- [x] Argon2id password hashing
- [x] httpOnly session cookie for the web app, plus a bearer token on the same server-side session
- [x] Zod validation on auth bodies
- [x] CORS allowlist and an auth rate-limit hook
- [x] Server-side permission bits and a guard. No community roles assign bits yet
- [x] OpenAPI/Swagger for the routes that exist
- [x] Web sign-in, register, and authenticated shell (no messages)
- [x] Shared packages used by the API, web, gateway, and worker
- [x] Unit tests for validation, hashing, and permissions; API integration test for register and login
- [x] GitHub Actions typecheck and test workflow
- [x] Playwright config scaffold only (browsers not installed, spec skipped, CI does not run it)
- [x] Email verification, password reset, TOTP, and WebAuthn: Prisma models, TypeScript interfaces, and HTTP 501 routes. Flows are not implemented
- [x] Gateway and worker scaffolds that exit after printing their status. Socket.IO and BullMQ are not dependencies yet
- [x] Docker Compose definition for Postgres, Redis, API, and web. Planned LiveKit, TURN, and monitoring profiles are notices, not products

## Milestone 2 — Communities and text

Not started.

- Communities, membership, and channel records
- Text messages persisted on the server
- Gateway process with Socket.IO for live delivery
- Assign real permission bits to roles and enforce them on message routes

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
- End-to-end encryption is not a Milestone 1 feature and is not claimed. Message storage design has not been chosen.

## Explicitly out of scope for Milestone 1

Realtime messaging, voice, video, moderation tools, bots, admin screens, an Android binary, and a service worker.
