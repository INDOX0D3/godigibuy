FROM node:26-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:26-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 SILKPORT_DATA=/data
RUN install -d -m 0700 -o node -g node /data
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json banks.json accounts.js bankDirectory.js limits.js orders.js payout.js seed.js shopHours.js transactions.js variants.js ./
COPY media.mjs read-model.mjs server.mjs config.mjs database.mjs activity.mjs account-mail.mjs mail-templates.mjs healthcheck.mjs ./
COPY migrations/ ./migrations/
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD ["node", "healthcheck.mjs"]
CMD ["node", "server.mjs"]
