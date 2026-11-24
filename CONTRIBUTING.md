# Contributing

7Chat uses pnpm. Do not add a second lockfile.

## Setup

Node.js 22 (see `.nvmrc`). pnpm 10.33.4 is pinned via `packageManager`.

```bash
cp .env.example .env
pnpm install
pnpm db:migrate
```

PostgreSQL and Redis must be reachable at the URLs in `.env` before `pnpm test` or `pnpm dev`.

## Checks

```bash
pnpm typecheck
pnpm test
```

`pnpm test` builds shared packages, generates the Prisma client, runs unit tests, and runs the API integration test. The integration test runs `prisma migrate deploy`.

Playwright lives in `tests/e2e`. Do not claim an end-to-end browser run unless you installed browsers and executed the suite. The committed spec is skipped.

## Packages

Shared code goes in `packages/*` and is imported by apps. Build packages (`pnpm build:packages`) before typechecking the API; the API resolves their `dist` output.

Change auth rules in `@7chat/validation` so the API and the web form stay on one schema.

## Secrets

Never commit `.env`, access tokens, or production passwords. `.env.example` is the list of variables. The Compose database password is a local default.

## Scope

Do not mark a roadmap item done if the code is a 501, a README, or an unrun test. Say which command you ran.

## Pull requests

GitHub Actions on pull requests runs typecheck and tests. See [AGENTS.md](AGENTS.md) if you are an automated contributor.
