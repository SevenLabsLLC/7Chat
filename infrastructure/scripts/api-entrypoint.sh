#!/bin/sh
set -eu
cd /app
pnpm --filter @7chat/api exec prisma migrate deploy
exec node apps/api/dist/main.js
