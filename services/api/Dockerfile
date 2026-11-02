# Express API image. Settings come from docker-compose.yml, not from .env inside the image.
# Build context is the repo root so src/db.js can import ../../../shared.
FROM node:22-alpine
WORKDIR /app/services/api

COPY services/api/package*.json ./
RUN npm ci --omit=dev

COPY shared /app/shared
COPY services/api/src ./src
COPY services/api/data ./data

EXPOSE 3001
CMD ["node", "src/server.js"]