# Notification worker: consumes hazards.detected and emails all signed-up users.
FROM node:22-alpine
WORKDIR /app/services/notification

COPY services/notification/package*.json ./
RUN npm ci --omit=dev

COPY services/notification/*.mjs ./

CMD ["node", "index.mjs"]
