# syntax=docker/dockerfile:1

FROM node:22-slim AS base
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

FROM base AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

RUN DB_USER=build DB_PASSWORD=build DB_HOST=build DB_DIRECT_HOST=build DB_DIRECT_PORT=5432 DB_NAME=build npm run db:generate
RUN npm run build

FROM base AS runtime
WORKDIR /app

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/src ./src

EXPOSE 5001
CMD ["node", "dist/server.js"]
