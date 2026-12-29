# syntax=docker/dockerfile:1

# API and web version in one image.

FROM node:24-alpine AS web
WORKDIR /app
# Copied before the source files. Otherwise, every source change repeats `npm ci`.
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/mobile apps/mobile
RUN npm run build:web

FROM node:24-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --omit=dev --workspace apps/api --no-audit --no-fund

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787 WEB_ROOT=/app/web
COPY --from=dependencies /app/node_modules node_modules
COPY packages/core packages/core
COPY apps/api apps/api
COPY --from=web /app/apps/mobile/dist web
USER node
EXPOSE 8787
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s \
  CMD wget --quiet --output-document=- http://127.0.0.1:$PORT/healthz || exit 1
# Node.js runs TypeScript files directly.
CMD ["node", "apps/api/src/main.ts"]
