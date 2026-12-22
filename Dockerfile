# Proof of Impact — backend service image.
#
# Build from the repo root:
#   docker build -t proof-of-impact-backend .
# Run (testnet config via env vars or --env-file .env):
#   docker run -p 8787:8787 -v poi-data:/app/data --env-file .env proof-of-impact-backend
#
# The backend runs TypeScript directly: Node 24 strips types at load, and
# node:sqlite is built in, so there is no compile step and no native deps.
FROM node:24-slim

ENV PNPM_HOME=/pnpm \
    NODE_ENV=production \
    PORT=8787 \
    HOST=0.0.0.0 \
    DATA_DIR=/app/data
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@11.16.0 --activate

WORKDIR /app

# Dependency layer: manifests first so source changes do not bust the pnpm cache
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
RUN pnpm install --frozen-lockfile --filter "@poi/backend..."

# App code (workspace-linked @poi/shared resolves to packages/shared/src/index.ts)
COPY packages/shared packages/shared
COPY apps/backend apps/backend

VOLUME /app/data
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "apps/backend/src/index.ts"]