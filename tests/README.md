# Tests

Unit tests live next to the packages they cover:

- `packages/validation` — registration and login schemas
- `packages/permissions` — bit checks
- `packages/config` — environment parsing
- `packages/sdk` — auth client requests
- `apps/api/src` — argon2id hashing, session token hashing, cookie flags, in-memory rate limit, permission guard

`apps/api/test/auth.integration.spec.ts` boots the Nest app against PostgreSQL and Redis. It applies `prisma migrate deploy` and covers register, cookie session, bearer session, logout, and rejected credentials.

`tests/e2e` is a Playwright scaffold. Browsers are not installed in Milestone 1, and CI does not run it. The spec is skipped.
