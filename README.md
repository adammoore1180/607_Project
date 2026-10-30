# Weather Sentry

**Weather Sentry** is a prototype weather hazard monitoring application. It lets users submit **sample weather observations**, detects potentially hazardous conditions, stores detections, and displays the results on a dashboard.

> **Development demo only:** Weather observations are synthetic, shelters are fictional, and the detections are **not official emergency warnings**. The current project does not connect to a live weather provider or send notifications.

## Tech stack

- **Frontend:** React, Vite, React Router, React Leaflet, OpenStreetMap
- **Backend:** Node.js and Express
- **Event messaging:** Apache Kafka
- **Database:** PostgreSQL
- **Deployment:** Docker Compose

## System architecture

```mermaid
flowchart LR
    UI["React frontend<br/>Dashboard & Warnings"] <-->|"HTTP /api"| API["Express API"]
    API -->|"Publish weather event"| RAW[("Kafka<br/>weather.observations.raw")]
    RAW --> DET["Hazard detection service"]
    DET -->|"Publish detected hazards"| HAZ[("Kafka<br/>hazards.detected")]
    HAZ --> STORE["Warning storage service"]
    STORE -->|"Save detections"| DB[("PostgreSQL<br/>hazard_events")]
    DB -->|"Read warnings & history"| API
```

The API receives sample observations. Kafka transports events between independent services, while PostgreSQL stores the detected hazards so the dashboard can retrieve them later.

## How weather hazard detection works

```mermaid
sequenceDiagram
    actor User
    participant UI as React UI
    participant API as Express API
    participant Kafka as Kafka topics
    participant Detector as Hazard detector
    participant Storage as Storage worker
    participant DB as PostgreSQL

    User->>UI: Submit demo weather
    UI->>API: POST /api/weather/demo
    API->>Kafka: WeatherDataReceived (weather.observations.raw)
    API-->>UI: 202 Accepted + eventId
    Kafka->>Detector: Deliver observation
    Detector->>Detector: Compare readings with thresholds
    opt One or more hazards found
        Detector->>Kafka: HazardDetected (hazards.detected)
        Kafka->>Storage: Deliver hazard event
        Storage->>DB: Insert into hazard_events
    end
    User->>UI: Refresh warnings
    UI->>API: GET /api/warnings
    API->>DB: Query saved detections
    DB-->>API: Hazard records
    API-->>UI: JSON response
    UI-->>User: Show detected hazards
```

The hazard detector currently checks three conditions:

| Hazard | Trigger |
| --- | --- |
| Extreme heat | Temperature **≥ 35 °C** |
| Extreme cold | Temperature **≤ −30 °C** |
| High wind | Wind speed **≥ 70 km/h** |

A single observation can produce multiple hazard events. An observation that does not cross a threshold produces no hazard event.

## Run locally with Docker

**Prerequisite:** Docker Desktop (or Docker Engine with Compose).

1. Open a terminal in the project root (the folder containing `docker-compose.yml`).
2. Create `.env` from `.env.example` and configure `POSTGRES_PASSWORD` and other database settings.

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell, use `Copy-Item .env.example .env` instead. Do not commit `.env`.

3. Start the stack:

   ```bash
   docker compose up -d --build
   ```

4. Open **http://localhost:5173** for the dashboard or **http://localhost:5173/warnings** for the hazard simulator.

To inspect or stop the services:

```bash
docker compose ps
docker compose logs -f api hazard-detection warning-storage
docker compose down
```

> **Reset demo data:** `docker compose down -v` removes the PostgreSQL and Kafka volumes, including stored detections. Use it only when you intend to start fresh.

## Try the demo

1. Go to **http://localhost:5173/warnings**.
2. Enter `Calgary`, `38` °C, and `80` km/h (the form's sample values).
3. Click **Send demo weather**. The API queues the observation in Kafka.
4. Click **Refresh** after the workers process the event.
5. Look for **Extreme heat** and **High wind** in the saved detections.
6. Visit **http://localhost:5173/history** to view the saved hazard history.

The main dashboard also displays detections and illustrative shelters on a map. It refreshes its API data every **45 seconds**.

## API endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Check API availability |
| `POST` | `/api/weather/demo` | Submit a synthetic weather observation |
| `GET` | `/api/warnings` | Retrieve the latest 30 stored hazard detections |
| `GET` | `/api/history` | Retrieve the latest 100 stored hazard detections |
| `GET` | `/api/shelters` | Retrieve fictional example shelters |

Example demo request:

```bash
curl -X POST http://localhost:3001/api/weather/demo \
  -H "Content-Type: application/json" \
  -d '{"location":"Calgary","temperatureC":38,"windSpeedKmh":80}'
```

A `202 Accepted` response means the observation was **queued**, not that hazard detection or database storage has completed.

## Main project folders

```text
frontend/                       React UI, dashboard and map
services/
  api/                          Express routes, Kafka publisher, database queries
  hazard-detection/             Threshold rules and Kafka event processing
  warning-storage/              Kafka consumer that saves hazards to PostgreSQL
infra/kafka/                    Kafka topic initialization
shared/                         Shared hazard database schema
docker-compose.yml              Docker service configuration
```

## Run tests

From the project root, after installing dependencies in the relevant folders:

```bash
npm --prefix services/hazard-detection test
node --test frontend/src/utils/dashboardData.test.mjs
```

These tests check hazard detection/event processing and dashboard data helpers. The frontend helper test uses Node's built-in test runner.

## Planned improvements

- Connect the backend to a **live weather API** instead of submitting sample observations.
- Add a working **login and authentication** flow (the current login page is a placeholder).
- Implement **email notifications** for relevant weather alerts.
- Integrate verified shelter information and routing services.

The repository includes placeholders for additional services; they should not be assumed to be implemented. This prototype is intended for learning and demonstrating an **event-driven architecture**, not for public safety decisions.
