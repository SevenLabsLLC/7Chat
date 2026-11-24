# Changelog

## 0.1.0 — Milestone 1 foundation

- pnpm monorepo with web, API, gateway scaffold, worker scaffold, admin placeholder, and Android README.
- NestJS API: register, login, logout, current user, Argon2id, Postgres sessions, Redis-backed auth rate limit, OpenAPI.
- Web app: dark-first theme, light tokens, sign in, register, authenticated shell without messages.
- Shared packages for types, Zod validation, env parsing, permission bits, brand tokens, and an auth SDK.
- Docker Compose for Postgres, Redis, API, and web. LiveKit, TURN, and monitoring profiles are notices only.
- Unit tests and an API integration test. Playwright config is a scaffold and is not executed in CI.

Email verification, password reset, TOTP, WebAuthn, messaging, voice, and encryption are not part of this release.
