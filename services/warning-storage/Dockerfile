# Warning storage worker: consumes hazards.detected and saves rows to PostgreSQL.
# Build context is the repo root so storageService.mjs can import ../../shared.
FROM node:22-alpine
WORKDIR /app/services/warning-storage

COPY services/warning-storage/package*.json ./
RUN npm ci --omit=dev

COPY shared /app/shared
COPY services/warning-storage/*.mjs ./

CMD ["node", "storageService.mjs"]
