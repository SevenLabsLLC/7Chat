# Deployment

Milestone 1 is meant to run on a developer machine. There is no production hosting, no TLS terminator in the default Compose file, and no secret manager.

## Environment

Copy `.env.example` to `.env`. Every variable the process reads is listed there. Do not commit `.env`.

`COOKIE_SECURE=auto` turns on the Secure cookie flag when `NODE_ENV=production`. Local HTTP must set `COOKIE_SECURE=false` or browsers will drop the cookie.

`ENABLE_SWAGGER` defaults to on outside production and off in production. Set it explicitly if you want the OpenAPI UI on a shared environment. The UI is not authenticated.

## Host toolchain

```bash
pnpm install
pnpm db:migrate
pnpm --filter @7chat/api dev
pnpm --filter @7chat/web dev
```

`pnpm dev` at the root builds packages, generates the Prisma client, and starts API and web together.

Apply migrations with `pnpm db:migrate` (`prisma migrate deploy`) against `DATABASE_URL`.

## Docker Compose

Milestone 1 verification ran the API and web on the host (PostgreSQL and Redis installed locally). Docker was not available in that environment, and port 5432 was already taken, so `docker compose up` was not executed there. The Compose file and Dockerfiles are still part of the repo.

From the repo root:

```bash
docker compose up --build
```

Published ports: Postgres `5432`, Redis `6379`, API `3001`, web `5173`. The web container is nginx serving the Vite build and proxying `/api` to the API container, so sign-in cookies work on http://localhost:5173.

Health checks: `pg_isready`, `redis-cli ping`, `GET /api/v1/health` (503 when Postgres is down; Redis down still returns 200 with `checks.redis: down`), and a wget of the web index.

The API image runs `prisma migrate deploy` before `node apps/api/dist/main.js`. Volumes `7chat_postgres` and `7chat_redis` hold data. `infrastructure/scripts/dev-down.sh` does not pass `-v`.

Profiles that are not part of a normal up:

```bash
docker compose --profile realtime up
docker compose --profile turn up
docker compose --profile observability up
```

`realtime` starts the LiveKit server described in `infrastructure/livekit/README.md`. The API container receives `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` so it can mint tokens. `turn` and `observability` still start an Alpine container that prints a not-implemented notice and exits. They are not TURN or Grafana.

`infrastructure/nginx/nginx.conf` is an edge stub for a later host. Compose does not start it. The web image has the proxy that Milestone 1 actually uses.

## CI

`.github/workflows/ci.yml` installs with a frozen lockfile, migrates, typechecks, and runs unit plus API integration tests against Postgres and Redis service containers. It does not build or push images and does not run Playwright.

## Production gaps

No TLS, no managed database, no horizontal scaling story, no backup command, and no reviewed container scan. Do not put the Compose dev password on a public network. Set a real `POSTGRES_PASSWORD`, a restrictive `CORS_ORIGINS`, `COOKIE_SECURE=true`, and `TRUST_PROXY=true` only behind a proxy you control.
