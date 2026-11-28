# Weather Sentry

**Weather Sentry** is a prototype weather hazard monitoring application. It monitors **weather observations**, detects potentially hazardous conditions, stores detections, and displays the results on a dashboard and notifies logged in users of hazards as well as directs users to the nearest shelter location.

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

## End-to-end notification architecture
```mermaid
flowchart TD
    WM["Weather monitoring<br/>Open-Meteo observations"]
    WM --> HD["Hazard detection<br/>Identify impacted location"]
    HD --> HAZ[("Kafka hazard event<br/>Example: location = Calgary")]
    HAZ --> NS["Notification service<br/>Extract location<br/>Query subscribers<br/>Deduplicate recipients"]
    NS -->|"Query subscribers"| DB[("PostgreSQL<br/>users<br/>user_notification_cities<br/>cities")]
    DB -->|"Return matching subscribers"| NS
    NS --> SMTP["SMTP email delivery<br/>Only subscribed users receive alerts"]

    style DB fill:#f1f8f3,stroke:#16a34a,color:#000
    style SMTP fill:#f1f8f3,stroke:#16a34a,color:#000
```


## Access the Deployed Application
WeatherSentry is available as a deployed web application and can be accessed directly using the following link without any local installation or Docker setup:

Live application: https://weathersentry.duckdns.org/

## Run locally with Docker

**Prerequisite:** Docker Desktop (or Docker Engine with Compose).

1.Create a ```.env``` file using the contents of ```use_this_env.pdf```  (available in the D2L attachments) and save it in the project's root directory.<br>
2.Open a terminal and navigate to the project root directory (the folder containing docker-compose.yml).<br>
3.Build and start all Docker services using the following command:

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
| `GET` | `/api/shelters` | Retrieve example shelters |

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


## Unit testing and coverage (current codebase)

The current unit-test suite covers the Express API, hazard detection/state changes,
frontend data and API helpers, notification rules, warning-storage event validation,
and shared configurations. It uses Node.js built-in tests and mocks for services
that are not required during isolated unit testing.

From the project root, using Node.js 22 or newer:

```bash
npm ci --prefix services/api   # required if API dependencies are not installed
npm test                       # run all tests and regenerate reports
```

See [unit test results](docs/testing/UNIT_TEST_RESULTS.md),
[raw output](docs/testing/UNIT_TEST_OUTPUT.txt),
[coverage report](docs/testing/COVERAGE_REPORT.md), and
[test plan](docs/testing/TEST_PLAN.md). Coverage is **not** application-wide:
only production modules loaded by the test suite are included. See the plan
for integration, browser and end-to-end testing still required.

## PostgreSQL, Kafka and React browser testing

The second test cycle adds **7 real PostgreSQL**, **1 isolated Kafka**, **1 optional full-pipeline**, and **8 Chromium browser** test cases, separate from the 124 unit tests. See the [integration and browser test plan](docs/testing/INTEGRATION_AND_BROWSER_TEST_PLAN.md).

```powershell
# One-time setup: configure your .env, install Docker Desktop and start it
npm ci --prefix services/api
docker compose up -d --build

# Only in a disposable local environment; creates temporary test schema/topic
$env:WS_ALLOW_INTEGRATION_WRITES = 'yes'
npm run test:integration

# Opt into an actual HTTP -> Kafka -> hazard detection -> PostgreSQL event
$env:WS_TEST_PIPELINE = '1'
npm run test:integration

# Real Chromium / React UI with deterministic stubbed HTTP responses
python -m pip install -r tests/browser/requirements.txt
python -m playwright install chromium
npm run test:browser
```

Outputs: <br>
[integration results](docs/testing/INTEGRATION_TEST_RESULTS.md) <br> 
[integration transcript](docs/testing/INTEGRATION_TEST_OUTPUT.txt) <br>
[browser results](docs/testing/BROWSER_TEST_RESULTS.md) <br>
[browser transcript](docs/testing/BROWSER_TEST_OUTPUT.txt) <br>
[manual_testing](docs/testing/Weather_Sentry_Updated_Testing_Report.pdf) <br>

Tests cannot receive a passing status without running; missing Docker, database, Kafka, or frontend are recorded explicitly as **NOT RUN**. Unit-only V8 coverage remains in the 
[code coverage report](docs/testing/COVERAGE_REPORT.md).

## Product Requirement Documentation
[product requirement documentation](docs/Weather_Sentry_SRS.pdf)


## Academic Integrity and Generative AI Disclosure

## Generative AI Usage

Generative AI tools, including OpenAI ChatGPT,Anthropic Claude and Google Gemini were used to assist with the development and documentation of Weather Sentry.

AI assistance was used in the following areas, where applicable:

- Software design and architectural discussions.
- Code generation, debugging, and troubleshooting.
- Code refactoring and optimization.
- Unit test development and identification of test scenarios.
- Technical documentation and requirements specification.
- Generation and refinement of Mermaid architecture diagrams.
- Docker configuration and deployment troubleshooting.

The development team remains responsible for the design, implementation, correctness, security, and functionality of the software system.

### External Resources and Technologies

Weather Sentry utilizes publicly available technologies, libraries, documentation, and external services, including:

- React and Vite
- Node.js and Express
- Apache Kafka
- PostgreSQL
- Docker and Docker Compose
- Open-Meteo Weather API
- OpenStreetMap and Leaflet
- DuckDNS
- Nodemailer delivery service

These resources are used to support the implementation of the application's functionality and infrastructure.

### Team Responsibility

The team acknowledges its responsibility to review, understand, test and meaningfully adapt AI-assisted code before submission. Team members are responsible for explaining their individual contributions, implementation decisions, and the overall operation of the system.

The project is submitted in accordance with the academic integrity and generative AI requirements outlined in the ENSF 607 Team Project Description.
