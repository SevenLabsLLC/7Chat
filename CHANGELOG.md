# Changelog

## 0.3.0 — Milestone 3 mail, staff, and a bearer client

- Email verification and password reset. The API queues BullMQ jobs and `apps/worker` delivers them.
- Staff admin app to list accounts and communities and revoke sessions.
- JVM bearer client under `apps/android`, tested without an Android SDK. No APK.
- TOTP, WebAuthn, and object-storage upload still return 501. Messages are not end-to-end encrypted.

## 0.2.0 — Milestone 2 communities and text

- Profiles, friends, communities, roles, channel overrides, text channels, direct messages, and group conversations.
- Cursor pagination, mention rows, replies, edits, deletes, read state, and unread counts.
- Socket.IO on the API process: session handshake, message events, typing, and Redis presence with a short reconnect grace. `apps/gateway` stays a stub.
- Web shell that reads and writes those resources. Markdown is stored as source and escaped before render.
- Avatar and banner upload is not implemented. Messages are not end-to-end encrypted.

## 0.1.0 — Milestone 1 foundation

- pnpm monorepo with web, API, gateway scaffold, worker scaffold, admin placeholder, and Android README.
- NestJS API: register, login, logout, current user, Argon2id, Postgres sessions, Redis-backed auth rate limit, OpenAPI.
- Web app: dark-first theme, light tokens, sign in, register, authenticated shell without messages.
- Shared packages for types, Zod validation, env parsing, permission bits, brand tokens, and an auth SDK.
- Docker Compose for Postgres, Redis, API, and web. LiveKit, TURN, and monitoring profiles are notices only.
- Unit tests and an API integration test. Playwright config is a scaffold and is not executed in CI.

Email verification, password reset, TOTP, WebAuthn, messaging, voice, and encryption are not part of this release.
