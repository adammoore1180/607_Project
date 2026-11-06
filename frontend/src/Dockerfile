# React frontend image. Built from the repo root by docker-compose.yml.
# Runs the Vite dev server; /api requests are proxied to API_PROXY_TARGET.
FROM node:22-alpine
WORKDIR /app

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./

EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
