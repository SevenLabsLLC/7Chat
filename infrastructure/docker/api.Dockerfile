FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

RUN corepack enable && corepack prepare pnpm@10.33.4 --activate

WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build:packages \
  && pnpm --filter @7chat/api exec prisma generate \
  && pnpm --filter @7chat/api build \
  && pnpm --filter @7chat/worker build

ENV NODE_ENV=production
EXPOSE 3001
CMD ["sh", "infrastructure/scripts/api-entrypoint.sh"]
