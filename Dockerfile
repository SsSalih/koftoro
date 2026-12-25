# syntax=docker/dockerfile:1

# --- Stage 1: Build React/Vite frontend ---
FROM node:22-slim AS client-builder
WORKDIR /app/client

COPY client/package*.json ./
RUN sh -c "if [ -f package-lock.json ]; then npm ci; else npm install; fi"

COPY client/ ./
RUN npm run build

# --- Stage 2: Build TypeScript backend ---
FROM node:22-slim AS server-builder
WORKDIR /app/server

COPY server/package*.json ./
RUN sh -c "if [ -f package-lock.json ]; then npm ci; else npm install; fi"

COPY server/ ./
RUN npm run build

# --- Stage 3: Minimal production runtime (Node 22 built-in node:sqlite, no native toolchain) ---
FROM node:22-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/data/koftoro.sqlite
ENV CLIENT_DIST=/app/client/dist

COPY server/package*.json ./server/
RUN cd server && sh -c "if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi"

COPY --from=server-builder /app/server/dist ./server/dist
COPY --from=client-builder /app/client/dist ./client/dist

RUN mkdir -p /data

VOLUME ["/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://localhost:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
