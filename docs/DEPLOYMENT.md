# Deployment

This file matches the root [DEPLOYMENT.md](../DEPLOYMENT.md). It describes how to run 7Chat. It is not a live deploy, and it does not change chat.seven-labs.com.

## Local toolchain

```bash
cp .env.example .env
pnpm install
pnpm db:migrate
pnpm dev
```

PostgreSQL and Redis must match `DATABASE_URL` and `REDIS_URL`. `COOKIE_SECURE=false` is required for local HTTP.

## Docker Compose

```bash
docker compose up --build
```

Default published ports: Postgres 5432, Redis 6379, API 3001, web 5173. The web container proxies `/api` so the session cookie is same-origin.

Profiles:

- `realtime` starts LiveKit. TURN is not included
- `turn` prints a notice and exits. It is not a TURN server
- `observability` starts Prometheus and Grafana. Grafana's default password is a local default

`infrastructure/scripts/dev-down.sh` does not pass `-v`.

## Production-shaped Compose

```bash
infrastructure/scripts/lab-tls.sh
POSTGRES_PASSWORD='replace-this-url-safe' \
CORS_ORIGINS='https://localhost' \
PUBLIC_APP_URL='https://localhost' \
docker compose -f docker-compose.production.yml up --build
```

That stack publishes 80 and 443, keeps Postgres and Redis off the host, sets secure cookies, turns Swagger off, and requires Redis for rate limits. The TLS edge returns 404 for `/api/v1/metrics`. `lab-tls.sh` writes a 30-day localhost certificate. Use a real certificate on a public name.

Voice stays off until LiveKit URL, key, and secret are set.

## Backups

`infrastructure/scripts/backup-postgres.sh` dumps Postgres and, when `UPLOAD_DIR` is a directory, tars those bytes. Redis is not the backup. `restore-postgres.sh` refuses to run without `--yes`.

## CI

GitHub Actions typechecks and tests. It does not build or push images and does not deploy.

## Gaps

No managed database, no horizontal scaling, no scheduled offsite backup, no log shipping, and no reviewed container scan. Do not put the Compose development password or the Grafana default on a public network.

Phase 1 did not deploy and did not touch a live host.
