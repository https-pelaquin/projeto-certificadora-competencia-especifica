# Produção: build do Vite servido pelo Caddy, que também faz o proxy de /api para a API
# e obtém o certificado HTTPS (o cookie de sessão é Secure em produção).
FROM node:24-bookworm-slim AS build

WORKDIR /app
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter utfpr-dacom-frontend

COPY apps/web apps/web
RUN pnpm --filter utfpr-dacom-frontend build

FROM caddy:2.10-alpine
COPY apps/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/dist /srv
