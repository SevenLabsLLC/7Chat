# Deployment

The default Compose file is a developer stack. There is no production hosting in this repository, and this document is not a live deploy. `docker-compose.production.yml` is a TLS shape for a host you run yourself. Do not treat it as a deploy of chat.seven-labs.com.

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

The Compose file and Dockerfiles are in the repo. A given machine may run the API against host Postgres and Redis instead of Compose. That does not change what the files describe.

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

`realtime` starts the LiveKit server described in `infrastructure/livekit/README.md`. The API container receives `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` so it can mint tokens. `turn` still starts an Alpine container that prints a not-implemented notice and exits. It is not a TURN server.

`observability` starts Prometheus 2.55.1 and Grafana 11.4.0. Prometheus scrapes `http://api:3001/api/v1/metrics`. Grafana is at http://localhost:3000 with user `admin` and password `GRAFANA_ADMIN_PASSWORD` (default `7chat`, a local default). The dashboard is provisioned. Logs are not shipped, and nothing pages on a failure.

`infrastructure/nginx/nginx.conf` is the TLS edge used by `docker-compose.production.yml`. The default Compose file does not start it. The web image still has its own `/api` proxy so local compose can set a same-origin session cookie. That image gzips text assets, caches `/assets/` as immutable, and sends the page security headers in `infrastructure/docker/security-headers.inc`.

## Production-shaped Compose

This is a host you run yourself. It does not deploy to chat.seven-labs.com and it does not read that host's secrets.

```bash
infrastructure/scripts/lab-tls.sh
POSTGRES_PASSWORD='replace-this-url-safe' \
CORS_ORIGINS='https://localhost' \
PUBLIC_APP_URL='https://localhost' \
docker compose -f docker-compose.production.yml up --build
```

`lab-tls.sh` writes a 30-day certificate for `CN=localhost` under `infrastructure/nginx/certs/`. That directory is gitignored. Use a real certificate on a public name. Postgres and Redis have no host ports. The API is not published except through nginx. Nginx redirects port 80 to 443, and it returns 404 for `/api/v1/metrics`. The API process sets `NODE_ENV=production`, `COOKIE_SECURE=true`, `ENABLE_SWAGGER=false`, `TRUST_PROXY=true`, and `RATE_LIMIT_REQUIRE_REDIS=true`. `POSTGRES_PASSWORD` has to be URL-safe because it is placed in `DATABASE_URL`. Voice stays off until `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` are set. An empty secret makes token routes return 503.

## Backups

`infrastructure/scripts/backup-postgres.sh <directory>` reads `DATABASE_URL` and writes a `pg_dump` custom-format file. It does not print the URL. When `UPLOAD_DIR` is a directory, it also tars those bytes. S3 objects are not downloaded. Redis is not dumped: sessions and messages are in Postgres.

`infrastructure/scripts/restore-postgres.sh --yes <dump-file>` runs `pg_restore --clean --if-exists` against `DATABASE_URL`. Without `--yes` it exits. It does not restore attachment files.

## CI

`.github/workflows/ci.yml` installs with a frozen lockfile, migrates, typechecks, and runs unit plus API integration tests against Postgres and Redis service containers. It does not build or push images and does not run Playwright.

## Production gaps

No managed database, no horizontal scaling story, no scheduled offsite backup, no log shipping, and no reviewed container scan. Do not put the Compose dev password or the Grafana default on a public network. `docker-compose.production.yml` is the shape for a host you control. It is not a deploy of this repository to a live URL.
