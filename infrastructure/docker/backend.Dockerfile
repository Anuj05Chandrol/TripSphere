FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
ENV SCARF_ANALYTICS=false
RUN npm ci --workspace backend --include-workspace-root --no-fund --no-audit
COPY backend backend
COPY database/migrations database/migrations
COPY database/seeds database/seeds
USER node
CMD ["node","node_modules/tsx/dist/cli.mjs","backend/src/server.ts"]
