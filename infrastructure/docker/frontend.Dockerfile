FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci --workspace frontend --include-workspace-root --no-fund --no-audit
COPY frontend frontend
ENV NEXT_TELEMETRY_DISABLED=1
ENV API_ORIGIN=http://api:4100
RUN npm run build --workspace frontend
WORKDIR /app/frontend
USER node
CMD ["node","../node_modules/next/dist/bin/next","start","--hostname","0.0.0.0"]
