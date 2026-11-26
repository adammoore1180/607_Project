# Notification worker: consumes hazards.detected and emails signed-up users in that city.
FROM node:22-alpine
WORKDIR /app/services/notification

COPY services/notification/package*.json ./
RUN npm ci --omit=dev

COPY services/notification/*.mjs ./

CMD ["node", "index.mjs"]
