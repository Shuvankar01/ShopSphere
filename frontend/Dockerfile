# Shared dependencies stage
FROM node:22-alpine AS deps
WORKDIR /app
RUN npm install -g npm@11.8.0
COPY package*.json ./
RUN npm ci

# Development stage (preserves devDependencies for Vite HMR)
FROM deps AS dev
COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "3000", "--strictPort"]

# Build stage
FROM deps AS build
COPY . .
RUN npm run build
# The SSR bundle keeps react / @tanstack/* as external imports, so the runtime
# dependencies have to ship with it. Dev-only tooling is not needed at runtime.
RUN npm prune --omit=dev

# Production stage (default final stage for docker-compose.yml)
FROM node:22-alpine AS production

# Security: non-root node user (provided by node alpine image)
USER node
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000

# package.json is required so Node treats dist/server/server.js as ESM.
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/server.mjs ./server.mjs

EXPOSE 3000
CMD ["node", "server.mjs"]
