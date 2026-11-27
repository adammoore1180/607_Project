# Weather Sentry — Unit Test Plan

## Purpose

Retest the current November 2026 codebase, retaining existing tests that still describe the implementation and adding coverage for new functionality. The test suite is automated, isolated, repeatable, and uses Node's built-in `node:test` and `node:assert/strict` libraries.

## Scope and approach

| Component | What unit tests exercise | Mocked or isolated dependencies |
|---|---|---|
| API | Account profile normalization, city rules, JWT middleware, Open-Meteo conversion, shelter capacity arithmetic and filtering, route validation and geometry, selected Express HTTP contracts and invalid requests | Simulated Open-Meteo/ORS HTTP responses, no PostgreSQL or Kafka connectivity |
| Hazard detection | Original heat/cold/wind tests, additional 7 hazard types, threshold boundaries, missing data behavior, transition generation, outbox transaction and publishing rules | Minimal fake database transactions and Kafka producer |
| Frontend | Dashboard data selection, simulation preview session storage, HTTP request serialization, authorization header, 401 session cleanup | In-memory `localStorage`/`sessionStorage`, stubbed `fetch`; no browser/DOM |
| Notifications | Configuration, SMTP message formatting/escaping, retry logic, subscriber lookup, duplicate detection, sent/failed logging | Fake mail transport and SQL query results; no real SMTP |
| Warning storage | Kafka event validation and construction of database INSERT parameters | Pure storage helper; no real Kafka/PostgreSQL |
| Shared configuration | Supported Alberta cities, schema invariants, seed names | None |

### Test categories

1. **Normal/common cases:** accepted observations, expected route comparisons, healthy API endpoints, email delivery to eligible users.
2. **Boundary cases:** exact hazard thresholds, forecast completeness, routing coordinates, humidity and negative readings, phone formats.
3. **Error cases:** malformed inputs, invalid tokens, unavailable providers, send failures, empty data, failed transactions and corrupted storage.
4. **State changes:** hazard detected, unchanged, updated, cleared, restarted, suppressed duplicates, durable outbox retry.

### Test isolation and execution

The tests do **not** start Docker, external servers or hosted services. The Express contract tests temporarily listen on `127.0.0.1` with an automatically allocated port. API tests require the project's API `node_modules`. All other test suites only load testable code and built-in Node modules; the notification mail transport is loaded lazily when actually creating an SMTP client.

Commands from project root:

```bash
# Install API runtime dependencies if missing; runs once
npm ci --prefix services/api

# Run all six suites and regenerate documentation, TAP output and LCOV coverage
npm test

# Same action, explicitly named for coverage-report generation
npm run test:coverage
```

Run just one component with `npm test --prefix services/api` (or replace the path with `services/hazard-detection`, `frontend`, `services/notification`, or `services/warning-storage`). The root runner is required to update the **combined** reports.

### Output files

| Artifact | Location | Purpose |
|---|---|---|
| Individual test inventory and status | `docs/testing/UNIT_TEST_RESULTS.md` | Every executed test, source file, actual PASS/FAIL, totals |
| Machine-readable test inventory | `docs/testing/UNIT_TEST_RESULTS.json` | Programmatic per-test results |
| Raw test transcript | `docs/testing/UNIT_TEST_OUTPUT.txt` | Unedited per-suite TAP stdout and stderr with errors/coverage output |
| Coverage report | `docs/testing/COVERAGE_REPORT.md` | Production-only file/component/combined line, branch and function coverage |
| Raw machine-readable coverage | `docs/testing/lcov/*.info` | Separate LCOV exports for the six components |

## Pass/fail criteria

- A suite is **PASS** only when its Node test runner exits with code 0, the coverage reporter also exits 0, and the TAP test count matches the number of parsed individual test results.
- The aggregate result is **PASS** only when all six component suites pass.
- A passing unit suite is *not* evidence of full system correctness, verified deployment or real-world warning accuracy.
- Coverage percentages measure only production files loaded by the unit test processes. Tests and `node_modules` are excluded. **Unimported modules are not included**, so the combined number must not be used as application-wide coverage.

## Known gaps and recommended next test cycle

1. Run database integration tests with a disposable PostgreSQL instance, including schema migrations, subscription persistence, hazard state retention, outbox concurrency, and duplicate message delivery.
2. Run Kafka integration tests with a disposable broker for raw observation → hazard detection → outbox publish → storage → notification.
3. Mock Google verification at the route boundary and add authenticated profile save/rollback tests with a transactional fake database.
4. Exercise successful `/api/weather/demo`, `/api/weather/live`, warnings/history retrieval and API error handling with injected Kafka/DB adapters, or a disposable integration stack.
5. Add browser-based React component tests for Dashboard, Warnings, Shelters, Profile, Login, maps and accessibility; current frontend suite covers helpers and HTTP wrapper only.
6. Validate live provider contracts and failure modes for Open-Meteo, Calgary shelter data, OpenRouteService and SMTP, in a safe non-production environment.
7. Add a performance/load test for the full pipeline; a unit test does not provide latency or throughput evidence.

The initial report in this ZIP is a snapshot from the uploaded code as tested. A new `npm test` regenerates it using the code available at that time.

## Code review observations (not changed by the test refresh)

- `services/api/src/app.js` registers `POST /api/weather/demo` twice. The second matching handler is redundant under the current routing flow; consider deleting the duplicate after reviewing the intended behavior.
- `services/hazard-detection/hazardConfig.mjs` declares `highWindKmh` twice with the same value. Remove one duplicate to make the threshold configuration unambiguous.
- The `weatherMonitor` polling loop and the React page-level components are still outside the unit test scope; they appear in the coverage report's explicit unmeasured-file inventory.

## Second cycle: real service integration and browser UI (added)

The initial 124 unit tests remain independent of Docker. The formerly recommended PostgreSQL/Kafka and browser checks now have runnable suites and **separate reports**:

- `npm run test:integration` — a temporary PostgreSQL schema, Kafka transport, and optionally the live API-to-Kafka-to-PostgreSQL pipeline (requires local Docker and explicit write opt-in).
- `npm run test:browser` — 8 headless Chromium tests of the actual React UI, with stubbed HTTP API responses (requires a running frontend and Python Playwright).

Full instructions, individual test inventory, non-destructive setup guidance and the unexecuted-state explanation are in [INTEGRATION_AND_BROWSER_TEST_PLAN.md](INTEGRATION_AND_BROWSER_TEST_PLAN.md). These are **not** included in the 124-case unit-test pass count or the existing V8 coverage percentages.
