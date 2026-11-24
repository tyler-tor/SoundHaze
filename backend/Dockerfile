# syntax=docker/dockerfile:1
#
# SoundHaze API image.
#
# API only: the React app is built separately and served from S3 + CloudFront,
# so nothing from frontend/ is in the image. The build context is backend/,
# and .dockerignore is an allowlist (no .env, local databases or node_modules).
#
#   docker build -t soundhaze-api backend
#   docker run --rm -p 8000:8000 --env-file backend/.env.production soundhaze-api
#
# Docker Desktop on an Apple-silicon Mac builds linux/arm64, which matches a
# Graviton EC2 (t4g.*). From an x86 machine:
#   docker buildx build --platform linux/arm64 -t soundhaze-api backend
#
# Stages:
#   deps     production dependencies only (no sqlite3: it is a dev dependency)
#   dev      every dependency, sqlite3 compiled for this image; used by
#            docker-compose.yml for local development with SQLite
#   runtime  the default (last) stage: what production runs
#
# Base: Debian bookworm-slim rather than Alpine. sharp ships prebuilt
# binaries for glibc on amd64 and arm64, and glibc avoids musl surprises.
ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV NODE_ENV=production \
    PORT=8000 \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false
WORKDIR /app

# ---- Stage: production dependencies -------------------------------------------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- Stage: local development (docker compose) --------------------------------
FROM base AS dev
ENV NODE_ENV=development
# sqlite3's prebuilt binary needs a newer glibc than bookworm has, so it is
# compiled here; that needs Python, make and a C++ compiler. (Not pinned: this
# stage is for local development only and never runs in production.)
# hadolint ignore=DL3008
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci \
 && npm rebuild sqlite3 --build-from-source --nodedir=/usr/local \
 && npm cache clean --force
COPY . .
COPY docker/entrypoint.sh docker/healthcheck.js /usr/local/bin/
RUN chmod 0755 /usr/local/bin/entrypoint.sh \
 && mkdir -p /data && chown node:node /data
USER 1000:1000
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "/usr/local/bin/healthcheck.js"]
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "--watch", "bin/www"]

# ---- Stage: production runtime (default) --------------------------------------
FROM base AS runtime
# The code belongs to root and is read-only for the app; the app runs as the
# image's unprivileged "node" user (uid 1000) and needs no writable folders
# (uploads go straight from memory to S3, the database is RDS).
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json .sequelizerc app.js awsS3.js ./
COPY bin/ bin/
COPY config/ config/
COPY db/ db/
COPY routes/ routes/
COPY scripts/ scripts/
COPY utils/ utils/
COPY docker/entrypoint.sh docker/healthcheck.js /usr/local/bin/
RUN chmod 0755 /usr/local/bin/entrypoint.sh

USER 1000:1000
EXPOSE 8000

# GET /api/health: no database, no cookies. The slim image has no curl, so
# the check is a few lines of Node.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "/usr/local/bin/healthcheck.js"]

# entrypoint.sh can run migrations / seeds first (RUN_MIGRATIONS=1,
# SEED_ON_START=1, both off by default), then runs CMD as PID 1, so the
# server receives docker stop's SIGTERM and shuts down cleanly.
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "bin/www"]
