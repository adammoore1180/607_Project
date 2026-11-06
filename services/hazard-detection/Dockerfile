# Hazard detection worker: consumes weather.observations.raw, publishes hazards.detected.
# Built from the repo root by docker-compose.yml.
FROM node:22-alpine
WORKDIR /app/services/hazard-detection

COPY services/hazard-detection/package*.json ./
RUN npm ci --omit=dev

COPY services/hazard-detection/*.mjs ./

COPY shared /app/shared

CMD ["node", "hazardDetectionService.mjs"]