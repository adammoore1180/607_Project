# Notification worker: consumes hazards.detected and emails matching subscribers.
# Build context is the repo root, like the other services.
FROM node:22-alpine
WORKDIR /app/services/notification

COPY services/notification/package*.json ./
RUN npm ci --omit=dev

COPY services/notification/*.mjs ./

CMD ["node", "index.mjs"]
