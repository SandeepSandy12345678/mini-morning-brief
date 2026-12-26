FROM node:22-alpine AS builder
WORKDIR /app/apps/api

COPY apps/api/package*.json ./
RUN npm ci

COPY apps/api/tsconfig*.json ./
COPY apps/api/src ./src
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app/apps/api
ENV NODE_ENV=production

COPY apps/api/package*.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/apps/api/dist ./dist
COPY db/migrations /app/db/migrations
COPY data/sample-data.csv /app/data/sample-data.csv

EXPOSE 4000
CMD ["node", "dist/server.js"]
