# Email notification worker: consumes hazards.detected and emails subscribed users.
# Built from the repo root by docker-compose.email.yml (same pattern as the other services).
FROM node:22-alpine
WORKDIR /app/services/email-notification

COPY services/email-notification/package*.json ./
RUN npm ci --omit=dev

COPY services/email-notification/src ./src

EXPOSE 3002
# Runs as the image's non-root "node" user.
USER node
CMD ["node", "src/index.mjs"]
