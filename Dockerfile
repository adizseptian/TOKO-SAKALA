# Build the React frontend and Node.js API with one locked dependency tree.
FROM oven/bun:1.3.5 AS build
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

# Install only server runtime dependencies; frontend bundles are already compiled into dist/web.
FROM oven/bun:1.3.5 AS prod-deps
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production --omit=optional

# Cloud Run runs the Node.js API and serves the compiled React app from the same origin.
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=prod-deps /app/package.json ./package.json
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

EXPOSE 8080
CMD ["node", "dist/server/index.js"]
