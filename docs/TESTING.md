# Testing

Node 22 and pnpm. `pnpm test` needs PostgreSQL. Redis should be running.

```bash
pnpm install
pnpm db:migrate
pnpm typecheck
pnpm test
```

There is no lint script in this repository. Do not record a lint pass that was not run.

## What `pnpm test` runs

Root `pnpm test` builds `packages/*`, runs `prisma generate`, then every workspace `test` script:

| Workspace | Runner | What it covers |
| --- | --- | --- |
| `@7chat/config` | Vitest | Environment parsing |
| `@7chat/mail` | Vitest | Mail helpers and a local SMTP transport test |
| `@7chat/permissions` | Vitest | Bit checks and role resolution |
| `@7chat/ui` | Vitest | Theme tokens and markdown escaping |
| `@7chat/validation` | Vitest | Register and login schemas |
| `@7chat/sdk` | Vitest | Auth client requests |
| `@7chat/api` | Vitest | Unit tests plus integration tests against Postgres |
| `@7chat/web` | Vitest | Client helpers: drafts, mentions, themes, PWA cache, alerts, switcher, rail folders, shortcuts |

`@7chat/admin`, `@7chat/worker`, and `@7chat/gateway` have no `test` script.

API integration files:

- `apps/api/test/auth.integration.spec.ts`
- `apps/api/test/milestone2.integration.spec.ts` through `milestone7.integration.spec.ts`
- `apps/api/test/profile-media.integration.spec.ts`
- `apps/api/test/phase1.integration.spec.ts`

Those files boot the Nest app, apply `prisma migrate deploy`, and talk to the real database.

## Results recorded on this branch

Phase 1 baseline and results stay in the Phase 1 notes. This Phase 2 branch started from `origin/main` at `0eb19c5`.

On this branch:

- `pnpm typecheck`: passed. Exit 0
- `pnpm test`: passed. Exit 0. **186 passed, 0 failed**
- `@7chat/api`: 87 passed, 27 files
- `@7chat/web`: 60 passed, 17 files
- Lint: not present

The seven new web tests cover rail folder layout, shell shortcuts, and quiet-hour time fields.

## Not run

- Playwright in `tests/e2e`. The spec is skipped. Browsers were not installed. CI does not run it
- Android `./gradlew :client:test :app:testDebugUnitTest`. No emulator image is installed
- A LiveKit room connection
- Docker Compose up
- Any deploy or live-host check

## CI

`.github/workflows/ci.yml` installs with a frozen lockfile, migrates, typechecks, and runs `pnpm test` against Postgres 16 and Redis 7. It does not run Playwright, Android, or image builds.
