# Weather Sentry — classroom demonstration

This is a separate working copy of the supplied feature-weather-data branch, with a functional weather-event dashboard. Preserve your current repository and uncommitted work. Extract this folder beside it (for example, `~/weather-sentry-demo`); do not overwrite a newer team branch blindly.

## What the demo does

- Displays a Calgary observation point, temperature, wind, source, timestamp, threshold rules, and latest detection results.
- Fetches Open-Meteo weather on demand; an optional checkbox refreshes every 60 seconds while the dashboard is open.
- Publishes five repeatable simulation scenarios: heat, cold, wind, combined heat/wind, and below-threshold conditions.
- Sends both real and simulated observations through Kafka and the existing hazard-detection service. The API never runs hazard detection itself.
- Shows correlated Kafka events, including an explicit processing-completed event for observations with zero hazards.
- Labels simulations throughout. The map shows one monitoring point, not a measured hazard footprint.

The thresholds are unchanged: heat >= 35 C, cold <= -30 C, wind >= 70 km/h. They are project rules, not official alert criteria.

## First launch of this copy

Docker Desktop must be running with WSL integration. Node 24 is suitable.

Stop the old project's containers and its API/frontend terminals first, because this copy uses the same host ports. From the old project folder:

```bash
cd ~/607_Project
docker compose down
```

Press Ctrl+C in the old API and frontend terminals. Then use the extracted demo folder:

```bash
cd ~/weather-sentry-demo
cp .env.example .env
nano .env
```

Replace the example PostgreSQL password with a local development password. This new Compose project uses its own named volumes; it does not migrate the old database. PostgreSQL is included for architecture parity but is not used by the dashboard read model.

Install the dependencies once:

```bash
npm --prefix frontend ci
npm --prefix services/api ci
npm --prefix services/hazard-detection ci
npm --prefix services/weather-data ci
```

Start infrastructure:

```bash
docker compose up -d
docker compose ps -a
```

Kafka and PostgreSQL should become healthy. `kafka-permissions` and `kafka-init` should exit with code 0. The new permissions service automates the volume ownership fix you already performed. PostgreSQL is exposed at localhost:5433; Kafka at localhost:9092.

Terminal 1 — API:

```bash
cd ~/weather-sentry-demo
npm --prefix services/api start
```

Wait for `Dashboard Kafka consumer ready`. The API creates/checks the required event topics automatically. Check http://localhost:3001/api/health.

Terminal 2 — detector (required for results):

```bash
cd ~/weather-sentry-demo
npm --prefix services/hazard-detection start
```

Wait for the consumer to join its group. Keep it running.

Terminal 3 — website:

```bash
cd ~/weather-sentry-demo
npm --prefix frontend run dev
```

Open http://localhost:5173. Wait for the green Kafka connection indicator.

You do not need a fourth weather-service terminal when using the dashboard's Fetch live weather button or auto-refresh checkbox.

## A two-minute demonstration

1. Explain that the monitored point is Calgary and the three threshold rules are hardcoded.
2. Click **Fetch live weather**. Show the OPEN-METEO source and observed timestamp. Live weather may produce zero hazards; that is an expected result. Current Open-Meteo values are model-based and may retain the same timestamp across several refreshes.
3. Click **Heat + wind**. Show the SIMULATED source and the two resulting hazards. The button publishes one observation to Kafka; the separate detector publishes two hazards and a completion event.
4. Open **Event history**. Point out `weather.data.received`, `hazards.detected`, and `weather.processing.completed`. Short IDs link each hazard to its original observation.
5. Try **Extreme cold** or **High wind** to demonstrate another rule.
6. Click **Below thresholds**. The latest observation shows zero hazards only after the detector confirms completion. Earlier hazards remain in the history; they are not presented as current results.
7. Mention that shelter matching, routes, notifications, and durable PostgreSQL storage are next milestones.

If Open-Meteo is unavailable, an error appears and the simulation buttons still work. Do not describe simulated input as real weather. External map tiles and optional fonts also require internet; weather cards and simulations remain usable without map tiles.

For a predictable demo, leave auto-refresh off while using simulations. Scenario buttons pause the checkbox's refresh. If a separate weather polling process is running, stop it with Ctrl+C first so it does not replace the latest simulated observation.

## Optional independent weather producer

Run this if you want to demonstrate weather polling as its own process, instead of using the UI refresh:

```bash
cd ~/weather-sentry-demo
npm --prefix services/weather-data start
```

This fetches immediately, then every 60 seconds. Requests are sequential, have a 12-second timeout, and retry on the next interval after failures. Ctrl+C stops the loop.

For one observation:

```bash
npm --prefix services/weather-data run once
```

Do not enable both the UI's automatic weather refresh and this poller unless you intend to produce duplicate observations.

## Subsequent sessions

Start Docker Desktop, then `docker compose up -d` from this folder. Start the API, detector, and frontend in three WSL terminals as above. Dependencies do not need reinstalling unless package files change.

## Shutdown

Press Ctrl+C in the API, detector, frontend, and any optional polling terminals. Then:

```bash
docker compose down
```

This preserves Kafka and PostgreSQL volumes. API session history is in memory and is cleared when the API restarts. The dashboard subscribes to new events for each API session; fetch or simulate a new observation after restarting it. Kafka retains its events, but this build does not reconstruct the dashboard history from them.

## Troubleshooting

- API unavailable: start the API and verify port 3001 is free. Vite forwards `/api` to 127.0.0.1:3001, so keep the configured frontend port 5173.
- Kafka disconnected: inspect `docker compose logs --tail=100 kafka kafka-init`. The API retries initial connection every 5 seconds after a connection attempt fails.
- Processing never completes: start the updated detector. Its new completion event is required to distinguish an idle detector from a zero-hazard result.
- CLI crash from the earlier context issue: `docker context use default` in WSL.
- Port in use: stop the previous project's processes and containers before launching this copy.
- npm install-script notice for esbuild: review with `npm --prefix frontend install-scripts ls`. If execution is blocked and the build fails, review the named package's script before approving it. Do not use `--force` or `--legacy-peer-deps` to hide dependency conflicts.

## Verification and limits

Checks in this workspace: production frontend build; 16 existing detector tests; 5 additional API/read-model tests (including all five scenarios, event correlation and deduplication, out-of-order topic delivery, bounded history, failed weather requests, bad input, and Kafka-unavailable responses).

The API tests inject a broker interface; they do not connect to real Kafka. Browser checks run the actual frontend and API with deterministic weather and broker test doubles to verify interactions, error handling, and layout. This environment has no Docker executable, so you must run the short demo sequence above to verify the real Kafka chain on your machine before presenting. No PostgreSQL persistence, real shelter suggestions, official warning feed, geographical hazard boundaries, flood detection, user accounts, or notifications are implemented.

## Code map

- `shared/weather.mjs`: topic names, simulated scenarios, validated Open-Meteo fetch.
- `services/api/src/kafkaBridge.js`: Kafka producer and dashboard consumer.
- `services/api/src/eventStore.js`: bounded in-memory read model.
- `services/api/src/app.js`: dashboard, live refresh, simulation, health endpoints.
- `services/hazard-detection`: existing detector, plus source labels and completion events.
- `services/weather-data/fetchWeather.mjs`: one-shot or polling weather producer.
- `frontend/src/WeatherContext.jsx`: API polling and publishing actions.
- `frontend/src/pages/Dashboard.jsx`: map, observations, scenarios, hazards, event feed.

REST flow: browser -> Express -> Kafka weather topic -> detector -> Kafka hazard/completion topics -> Express read model -> browser. The browser refreshes the read model every 1.5 seconds; it does not connect directly to Kafka. Both the HTTP refresh and independent poller use the same Open-Meteo helper.

Third-party documentation: https://kafka.js.org/docs/consuming ; https://open-meteo.com/en/docs ; https://www.openstreetmap.org/copyright .
