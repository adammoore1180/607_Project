# Weather Sentry — Service Integration and Browser Test Plan

## Purpose and test classification

This is the second test cycle, after the 124-case Node.js unit suite. **Unit, integration and browser test results are separate:** a passing unit suite cannot substitute for a database or Kafka connection, and mocked API responses in the browser suite cannot prove back-end processing.

| Suite | How it works | Test isolation | What it does NOT prove |
|---|---|---|---|
| PostgreSQL integration (7 cases) | Runs actual production schema DDL, hazard state/outbox operations, idempotent storage INSERTs and recipient joins against a real PostgreSQL server | Generates and drops a uniquely named `ws_it_*` schema, with no dependence on existing application records | Live Kafka delivery or SMTP dispatch |
| Kafka integration (1 case) | Creates a unique topic, sends a typed weather event through a real KafkaJS producer, consumes it with a new consumer group and compares the JSON | One `ws-it-*` topic and consumer group per run, with attempted topic deletion afterward | Hazard processing or persistence by the deployed workers |
| Live pipeline (1 case, optional) | Issues `POST /api/weather/demo`, then checks for the corresponding hazard in PostgreSQL and the `/api/warnings` endpoint | Sends weather for a never-used synthetic location, then deletes matching database rows | Guarantee of real-world alerts or email delivery; Kafka still retains the original synthetic observation until topic retention expires |
| Chromium browser (8 cases) | Renders real React pages in headless Chromium and exercises routing, guest guards, input handling, success/error presentation, dashboard filtering and mobile navigation | Replaces only `/api/**` calls with deterministic HTTP responses; runs without Google sign-in or live SMTP | Backend behavior, production authentication, or provider accuracy |

## Safety and prerequisites

- **Use a local, disposable Docker Compose development stack. Never run write-enabled integration tests against production or a database containing valuable data.** The tests use your configured PostgreSQL credentials and Kafka broker, but require explicit `WS_ALLOW_INTEGRATION_WRITES=yes` before creating any tables/topics.
- Install Node.js 22+ and Docker Desktop with Docker Compose; keep Docker Desktop running. PostgreSQL is exposed on localhost port **5432**, Kafka on **9092**, Express API on **3001** and React on **5173**.
- Create `.env` from `.env.example`; configure the PostgreSQL password and JWT secret. On Windows, `Copy-Item .env.example .env`. The Compose backend services use their *internal* `postgres:5432` and `kafka:19092` endpoints; scripts run from **Windows** and must use `127.0.0.1:5432` and `127.0.0.1:9092` instead.
- Run `npm ci --prefix services/api` so the integration tests can import the same `pg` and `kafkajs` packages as the production API.
- Install Python 3 with Playwright for browser tests: `python -m pip install -r tests/browser/requirements.txt` and `python -m playwright install chromium`. If Chromium is already installed at a custom path, set `WS_CHROMIUM_PATH`.
- The suites do not authenticate with Google or send real SMTP mail. **Do not put real customer emails into the test database.** A synthetic city is deliberately not a subscribed monitored location.

## Reproducing all tests on Windows PowerShell

From the repository root:

```powershell
Copy-Item .env.example .env           # only if .env does not exist; edit your password
npm ci --prefix services/api
npm test                               # 124-case unit suite + coverage

docker compose up -d --build
docker compose ps
docker compose logs --tail 40 api hazard-detection warning-storage

# The isolated PostgreSQL and Kafka tests (NO full pipeline by default):
$env:WS_ALLOW_INTEGRATION_WRITES = 'yes'
npm run test:integration

# Include one synthetic event through actual API -> Kafka -> workers -> PostgreSQL.
# Run ONLY on disposable infrastructure. The other 8 tests run again as well.
$env:WS_TEST_PIPELINE = '1'
npm run test:integration

# Browser UI tests (real Chrome + mocked /api endpoints):
python -m pip install -r tests/browser/requirements.txt
python -m playwright install chromium
npm run test:browser
```

The commands leave Docker running for investigation. Use `docker compose down` to stop it. `docker compose down -v` **permanently deletes** the stack's Kafka and PostgreSQL volumes; use it only if you deliberately want to reset demo data.

If the `.env` is not loaded by your shell, the integration runner reads it via Node's `--env-file-if-exists=.env` flag. In Windows PowerShell environment variables take precedence over `.env` values. Use the *host-accessible* Kafka and PostgreSQL addresses shown above.

## Individual tests and expected behavior

### PostgreSQL

| ID | Test | Expected result |
|---|---|---|
| PG-01 | Production schema + monitored city seed | Tables exist; Calgary is seeded |
| PG-02 | Hazard detection + duplicate weather | Heat hazard persists, replayed observation skipped, transition stored in outbox |
| PG-03 | Duplicate Kafka storage event | Production storage INSERT creates a single hazard event for the same `event_id` |
| PG-04 | Hazard clearance | Later safe observation changes stored hazard status to `clear` |
| PG-05 | Subscriptions and cascading deletion | Calgary subscriber found; Edmonton excluded; deleting user deletes subscriptions |
| PG-06 | Notification deduplication | Same event/email pair cannot be inserted twice |
| PG-07 | Transaction rollback | Invalid observation fails with no hazard state or cursor left behind |

### Kafka and live pipeline

| ID | Test | Expected result |
|---|---|---|
| KF-01 | Kafka message round-trip | Producer and consumer exchange the identical event on a temporary topic |
| PIPE-01 | Live weather to stored warning | A successful `202 Accepted` is followed by stored heat event and an active warnings API entry |

### Browser UI

| ID | Test | Expected result |
|---|---|---|
| UI-01 | Guest landing/navigation | Guest opens the dashboard and Warnings using actual navigation |
| UI-02 | Protected Profile | Guest attempting Profile is redirected to Login |
| UI-03 | Weather simulator success | Form serializes numeric values and shows queued status |
| UI-04 | Weather simulator failure | Server error is shown; no success message appears |
| UI-05 | Hazard history | History table displays a mock stored heat record |
| UI-06 | Guest route restrictions | Shelters loads but requires login for route calculation |
| UI-07 | Dashboard city selection | City picker responds to selection change |
| UI-08 | Mobile navigation | Mobile menu can open the History page |

## Reports and acceptance criteria

| Report | Generated by |
|---|---|
| `UNIT_TEST_RESULTS.md`, `UNIT_TEST_OUTPUT.txt`, `COVERAGE_REPORT.md`, LCOV | `npm test` |
| `INTEGRATION_TEST_RESULTS.md`, `.json`, `INTEGRATION_TEST_OUTPUT.txt` | `npm run test:integration` |
| `BROWSER_TEST_RESULTS.md`, `.json`, `BROWSER_TEST_OUTPUT.txt` | `npm run test:browser` |

A test is marked **PASS** only when its assertion actually runs successfully. If Docker, PostgreSQL, Kafka, Python Playwright or the frontend is unavailable, tests are recorded as **NOT RUN**, with the exact blocker, and the command returns a nonzero exit status. Any failed assertion is a **FAIL**, not a skip. Integration and browser checks are not included in the V8 unit code coverage denominator; the coverage report explicitly describes its unit-test-only scope.

## Remaining recommended tests

- End-to-end Google sign-in and profile updates require test OAuth credentials or a safely instrumented identity-provider stub.
- Notification delivery to an inbox needs a disposable SMTP catcher (for example MailHog), a test-only recipient, and assertions against the catcher; this suite does not send real mail.
- Open-Meteo, shelter data and ORS provider contract/load/failure tests need stable sandbox data and rate-limit protections.
- A11y auditing, production builds, cross-browser rendering and load testing remain separate follow-up work.

## Current execution snapshot

The checked-in reports show 124/124 passing unit tests. The integration and browser suites were **not executed in the preparation environment** because it had no Docker/PostgreSQL/Kafka services or Vite frontend server. Their `NOT RUN` results are deliberate and do not indicate project correctness or failure. Run the commands above on the Docker-enabled developer machine to obtain actual service and browser results.
