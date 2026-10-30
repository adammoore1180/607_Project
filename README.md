
# Weather Sentry — Local integration demo (React + Express + Kafka + PostgreSQL)

This is a **development demo**, not a production emergency warning system. It adapts the uploaded Weather Sentry repo without changing the existing Docker Kafka/PostgreSQL configuration. Weather observations and detections in this demo are synthetic.

## Data flow

React (localhost:5173) -> HTTP /api -> Express (localhost:3001) -> Kafka `weather.observations.raw` -> hazard-detection worker -> Kafka `hazards.detected` -> warning-storage worker -> PostgreSQL `hazard_events` -> Express GET /api/warnings and /api/history -> React

Your existing Kafka topic setup remains responsible for creating the six topics (in `infra/kafka/create-topics.sh`). The modified hazard detector now uses those same names.

<!-- Docker quick start: services are defined in docker-compose.yml, settings come from .env. -->
## Quick start: run everything with Docker

Requires Docker Desktop. From the project root:

```powershell
Copy-Item .env.example .env    # then set POSTGRES_PASSWORD in .env
docker compose up -d --build
docker compose ps              # kafka, postgres, api show "healthy"; kafka-init "Exited (0)"
```

Open http://localhost:5173/ for the redesigned overview dashboard, or http://localhost:5173/warnings to send synthetic weather observations. Useful commands:

```powershell
docker compose logs -f api hazard-detection warning-storage   # follow service logs
docker compose up -d --build api                              # rebuild one service after a code change
docker compose down                                           # stop everything (data is kept)
```

## Run the Node services locally instead (Windows PowerShell, from project root)

Use this when you want to edit code without rebuilding images. Start only the infrastructure with `docker compose up -d kafka kafka-init postgres`, then follow the steps below and skip step 3.

1. Install Docker Desktop and Node.js (Node 22.12+ is suitable for this Vite version). Keep Docker Desktop running.
2. Copy `.env.example` to `.env` and edit the database password (replace the placeholder). The original uploaded project's `.env` was intentionally excluded from this ZIP. If you already have an existing postgres volume, **reuse your original `.env` DB credentials** rather than changing them; `docker compose down -v` removes stored data and is **not** required.
3. Run `docker compose up -d` from the project root. Check `docker compose ps`; wait for Kafka and PostgreSQL to be healthy and for the one-shot `kafka-init` service to complete before starting Node.js.
4. Install dependencies (run each from the project root). This generates a new API lockfile with `pg` and `kafkajs`:

```powershell
npm --prefix frontend install
npm --prefix services/api install
npm --prefix services/hazard-detection install
npm --prefix services/warning-storage install
```

5. In **four separate terminals**, starting from the project root, run:

```powershell
# Terminal 1 — API (creates PostgreSQL table and connects to Kafka)
npm --prefix services/api start

# Terminal 2 — Hazard detector (Kafka consumer & producer)
npm --prefix services/hazard-detection start

# Terminal 3 — Warning/hazard storage consumer (Kafka -> PostgreSQL)
npm --prefix services/warning-storage start

# Terminal 4 — React frontend
npm --prefix frontend run dev
```

6. Open http://localhost:5173/warnings, click **Send demo weather**, wait briefly, then **Refresh**. Default 38 °C and 80 km/h exceeds thresholds for extreme heat and high winds; two hazard records should appear.
7. Open http://localhost:5173/history to see the saved events; restart the API, and the records should remain in PostgreSQL.

## Quick checks

```powershell
# Docker container status
docker compose ps
# API health check (PowerShell)
Invoke-RestMethod http://localhost:3001/api/health
# Read hazards from API
Invoke-RestMethod http://localhost:3001/api/warnings
# Inspect stored PostgreSQL rows (PowerShell)
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT hazard_type,location,observed_at FROM hazard_events ORDER BY recorded_at DESC LIMIT 10;"'
# List Kafka topics
docker compose exec -T kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server kafka:19092 --list
```

## Endpoints and caveats

- `GET /api/health`: API reachability (does not prove all workers are online).
- `GET /api/shelters`: fictional mock shelter records.
- `POST /api/weather/demo`: accepts JSON like `{ "location": "Calgary", "temperatureC": 38, "windSpeedKmh": 80 }`, publishes a synthetic Kafka event; returns HTTP 202 when queued, **not** when it has been processed.
- `GET /api/warnings`: reads latest 30 hazard detections from PostgreSQL; naming is for compatibility with existing frontend route; these are not issued emergency warnings.
- `GET /api/history`: latest 100 hazard detections.
- Kafka inside Docker listens on `kafka:19092`; local Node.js processes use `localhost:9092`. PostgreSQL inside Docker is `postgres:5432`; local Node.js processes use `127.0.0.1:5432`.
- The frontend Vite dev server proxies `/api` to localhost:3001. For production deployment, configure a real API origin/reverse proxy, disable or protect the demo event endpoint, and add authentication/authorization.
- The API and storage service each create `hazard_events` if absent. `ON CONFLICT (event_id) DO NOTHING` prevents duplicates on redelivery.
- Neither actual weather ingestion, warning issuance/delivery, nor user authentication is implemented yet. Hazard-storage is a minimal database integration demonstration, not a complete warning storage workflow.

## Dashboard update

The React overview at `http://localhost:5173/` now includes weather measurements from the latest stored **synthetic hazard detection**, hazard summaries, city-selectable Leaflet maps, and the fictional shelter list. Data is refreshed every 45 seconds, with a manual Refresh option. The API mock shelters now include explicitly **synthetic coordinates** for map visualization only; they are not real shelters. Hazard map symbols denote municipality centers, **not actual hazardous areas**. There is still **no live weather provider**, no official shelter feed, and no route service. The dashboard intentionally shows missing readings and connection errors rather than inventing live data. See `frontend/README.md` for endpoint details.
