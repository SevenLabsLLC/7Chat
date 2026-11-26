FROM node:22-bookworm-slim AS build

RUN corepack enable && corepack prepare pnpm@10.33.4 --activate

WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build:packages && pnpm --filter @7chat/web build

FROM nginx:1.27-alpine
RUN apk add --no-cache wget
COPY infrastructure/docker/web.nginx.conf /etc/nginx/conf.d/default.conf
COPY infrastructure/docker/security-headers.inc /etc/nginx/security-headers.inc
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 5173
