# Tests

`pnpm test` builds shared packages, generates the Prisma client, and runs every package or app that has a `test` script. API integration tests need PostgreSQL. Redis should be running.

See [docs/TESTING.md](../docs/TESTING.md) for the commands, the files that ran, and what is still skipped.

`tests/e2e` is a Playwright scaffold. Browsers are not installed, and CI does not run it. The spec is skipped.
