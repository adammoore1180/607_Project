FROM node:22-alpine
WORKDIR /app/services/notification
COPY services/notification/package*.json ./
RUN npm ci --omit=dev
COPY shared /app/shared
COPY services/notification/*.mjs ./
CMD ["node", "notificationService.mjs"]
