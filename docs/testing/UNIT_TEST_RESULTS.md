# Weather Sentry — Unit Test Results

**Run time (UTC):** 2026-11-27T01:01:50.319Z  
**Node.js:** v24.22.1  
**Execution:** `npm test` from repository root  
**Overall:** **124 passed, 0 failed, 0 skipped (out of 124)**  
**Run status:** **PASS**

## Summary by component

| Component | Passed | Failed | Skipped | Total | Status |
|---|---:|---:|---:|---:|---|
| API | 42 | 0 | 0 | 42 | PASS |
| Hazard detection | 38 | 0 | 0 | 38 | PASS |
| Frontend | 16 | 0 | 0 | 16 | PASS |
| Notifications | 18 | 0 | 0 | 18 | PASS |
| Warning storage | 7 | 0 | 0 | 7 | PASS |
| Shared configuration | 3 | 0 | 0 | 3 | PASS |

## Individual test cases and actual results

The entries below are the test names executed by Node.js. Each status comes from the captured TAP output, **not** from a manually predicted result.

### API

| # | Test case | File | Result |
|---:|---|---|---|
| 1 | GET /api/health returns service status | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 2 | GET /api/monitored-cities returns sorted configured cities | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 3 | POST /api/weather/demo rejects missing or blank location | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 4 | POST /api/weather/demo rejects malformed temperature and wind speed | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 5 | POST /api/weather/demo rejects humidity outside 0–100 | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 6 | POST /api/weather/demo rejects invalid snowfall and forecast values | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 7 | POST /api/weather/demo requires boolean hailCodeSupported | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 8 | POST /api/weather/live returns 400 for an unsupported city without provider access | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 9 | GET /api/shelters rejects unsupported cities | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 10 | unrecognized API endpoint returns JSON 404 | `services/api/tests/apiContract.test.mjs` | **PASS** |
| 11 | normalizes Canadian ten-digit phone numbers in accepted display formats | `services/api/tests/auth.test.mjs` | **PASS** |
| 12 | rejects invalid phone values and extensions | `services/api/tests/auth.test.mjs` | **PASS** |
| 13 | canonicalizes monitored city names without accepting unknown names | `services/api/tests/auth.test.mjs` | **PASS** |
| 14 | maps database user to public fields without leaking private columns | `services/api/tests/auth.test.mjs` | **PASS** |
| 15 | public user falls back to empty subscriptions and marks completed profile | `services/api/tests/auth.test.mjs` | **PASS** |
| 16 | authorization returns 503 when login is not configured | `services/api/tests/auth.test.mjs` | **PASS** |
| 17 | authorization permits a valid signed token and rejects invalid tokens | `services/api/tests/auth.test.mjs` | **PASS** |
| 18 | maps supported current weather fields to Weather Sentry fields | `services/api/tests/liveWeather.test.mjs` | **PASS** |
| 19 | rejects missing, nonnumeric, and invalid-time current observations | `services/api/tests/liveWeather.test.mjs` | **PASS** |
| 20 | aggregates a complete 24-hour past/forecast and calculates blizzard run | `services/api/tests/liveWeather.test.mjs` | **PASS** |
| 21 | does not claim a full forecast if data are missing | `services/api/tests/liveWeather.test.mjs` | **PASS** |
| 22 | returns zero blizzard hours when complete forecast does not meet conditions | `services/api/tests/liveWeather.test.mjs` | **PASS** |
| 23 | getCurrentWeather rejects unsupported cities before any network call | `services/api/tests/liveWeather.test.mjs` | **PASS** |
| 24 | getCurrentWeather sends selected coordinates and maps stubbed Open-Meteo response | `services/api/tests/liveWeather.test.mjs` | **PASS** |
| 25 | getCurrentWeather reports upstream HTTP errors | `services/api/tests/liveWeather.test.mjs` | **PASS** |
| 26 | accepts Alberta bounding coordinates and rejects out-of-range or NaN | `services/api/tests/routing.test.mjs` | **PASS** |
| 27 | rejects unsupported routing city, mode and bad addresses | `services/api/tests/routing.test.mjs` | **PASS** |
| 28 | rejects unavailable mapped shelters without querying routing provider | `services/api/tests/routing.test.mjs` | **PASS** |
| 29 | missing routing API key gives an explicit 503 error | `services/api/tests/routing.test.mjs` | **PASS** |
| 30 | compares routes using stubbed geocoder and matrix and filters invalid entries | `services/api/tests/routing.test.mjs` | **PASS** |
| 31 | outside-Alberta geocode is rejected | `services/api/tests/routing.test.mjs` | **PASS** |
| 32 | incomplete matrix response returns provider error | `services/api/tests/routing.test.mjs` | **PASS** |
| 33 | directions validates shelter and origin and reports absent shelters | `services/api/tests/routing.test.mjs` | **PASS** |
| 34 | directions maps geometry into leaflet coordinate order and rounds distances | `services/api/tests/routing.test.mjs` | **PASS** |
| 35 | invalid routing geometry returns a 502 provider response error | `services/api/tests/routing.test.mjs` | **PASS** |
| 36 | historical unoccupied count subtracts usage from capacity | `services/api/tests/shelters.test.mjs` | **PASS** |
| 37 | historical count never returns negative beds | `services/api/tests/shelters.test.mjs` | **PASS** |
| 38 | historical count returns null for unavailable or malformed values | `services/api/tests/shelters.test.mjs` | **PASS** |
| 39 | mapped shelter locations are valid numbers and filtered to chosen city | `services/api/tests/shelters.test.mjs` | **PASS** |
| 40 | unsupported shelter city fails with HTTP 400-equivalent error | `services/api/tests/shelters.test.mjs` | **PASS** |
| 41 | Airdrie returns empty historical records without network access | `services/api/tests/shelters.test.mjs` | **PASS** |
| 42 | Edmonton historical results preserve count and include mapped coordinates where available | `services/api/tests/shelters.test.mjs` | **PASS** |

### Hazard detection

| # | Test case | File | Result |
|---:|---|---|---|
| 1 | Detects extreme heat | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 2 | Detects extreme cold | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 3 | Detects high wind | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 4 | Detects multiple simultaneous hazards | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 5 | Returns an empty array for normal weather | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 6 | Detects heat exactly at the threshold | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 7 | Does not detect heat below the threshold | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 8 | Detects cold exactly at the threshold | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 9 | Detects wind exactly at the threshold | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 10 | Rejects nonnumeric temperature | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 11 | Rejects missing location | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 12 | Rejects negative wind speed | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 13 | Rejects invalid observation timestamp | `services/hazard-detection/detectHazards.test.mjs` | **PASS** |
| 14 | optional hazard fields are unknown when measurements are absent | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 15 | complete benign readings produce clear hazard states | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 16 | snowfall watch and warning thresholds are distinct and inclusive | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 17 | blizzard-like forecast needs four consecutive qualifying hours | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 18 | elevated fire-weather screening escalates from watch to warning | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 19 | fire-weather risk is clear if rainfall is above threshold | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 20 | rainfall-related flood watch and warning threshold are inclusive | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 21 | freezing rain and thunderstorm weather codes are separately classified | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 22 | hail classification requires a hail-capable source flag | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 23 | detectHazards includes severity, reason and core measurements for active alerts | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 24 | rejects invalid shapes, nonfinite core measurements and empty timestamp | `services/hazard-detection/hazardAssessment.test.mjs` | **PASS** |
| 25 | recordWeatherState writes new hazard, outbox message and cursor in one transaction | `services/hazard-detection/hazardState.test.mjs` | **PASS** |
| 26 | recordWeatherState skips older observations and releases transaction | `services/hazard-detection/hazardState.test.mjs` | **PASS** |
| 27 | recordWeatherState emits no message for clear weather without prior hazard | `services/hazard-detection/hazardState.test.mjs` | **PASS** |
| 28 | recordWeatherState rolls back and releases client after database failure | `services/hazard-detection/hazardState.test.mjs` | **PASS** |
| 29 | flushHazardOutbox publishes and marks successfully sent messages | `services/hazard-detection/hazardState.test.mjs` | **PASS** |
| 30 | flushHazardOutbox does not mark an unsent message as published | `services/hazard-detection/hazardState.test.mjs` | **PASS** |
| 31 | first high wind generates a warning | `services/hazard-detection/hazardTransitions.test.mjs` | **PASS** |
| 32 | unchanged high wind generates no duplicate | `services/hazard-detection/hazardTransitions.test.mjs` | **PASS** |
| 33 | high wind clearing generates one event | `services/hazard-detection/hazardTransitions.test.mjs` | **PASS** |
| 34 | a cleared hazard can activate again | `services/hazard-detection/hazardTransitions.test.mjs` | **PASS** |
| 35 | severity increases produce an update | `services/hazard-detection/hazardTransitions.test.mjs` | **PASS** |
| 36 | Converts a weather event into hazard events | `services/hazard-detection/processWeatherEvent.test.mjs` | **PASS** |
| 37 | Produces no events when no hazards exist | `services/hazard-detection/processWeatherEvent.test.mjs` | **PASS** |
| 38 | Rejects an event with the wrong type | `services/hazard-detection/processWeatherEvent.test.mjs` | **PASS** |

### Frontend

| # | Test case | File | Result |
|---:|---|---|---|
| 1 | uncredentialed API requests use JSON headers without an Authorization header | `frontend/src/api.test.mjs` | **PASS** |
| 2 | authorized requests send bearer token, preserve options and escape city query | `frontend/src/api.test.mjs` | **PASS** |
| 3 | profile update serializes JSON and selects PUT method | `frontend/src/api.test.mjs` | **PASS** |
| 4 | Google login and weather demo POST serialize correct request bodies | `frontend/src/api.test.mjs` | **PASS** |
| 5 | 401 error clears the expired session and dispatches a session-ended event | `frontend/src/api.test.mjs` | **PASS** |
| 6 | older 401 response does not clear a newer login | `frontend/src/api.test.mjs` | **PASS** |
| 7 | server errors fall back to HTTP status if error body is not valid JSON | `frontend/src/api.test.mjs` | **PASS** |
| 8 | explicit logout removes the token and notifies the application | `frontend/src/api.test.mjs` | **PASS** |
| 9 | city filter is case-insensitive and handles missing values | `frontend/src/utils/dashboardData.test.mjs` | **PASS** |
| 10 | only numeric known measurements are displayed | `frontend/src/utils/dashboardData.test.mjs` | **PASS** |
| 11 | merges multiple hazards originating from the same weather observation | `frontend/src/utils/dashboardData.test.mjs` | **PASS** |
| 12 | returns null when no measured hazard data exist | `frontend/src/utils/dashboardData.test.mjs` | **PASS** |
| 13 | saves and retrieves simulated weather in session storage | `frontend/src/utils/weatherPreview.test.mjs` | **PASS** |
| 14 | clearing a simulation removes it from the preview | `frontend/src/utils/weatherPreview.test.mjs` | **PASS** |
| 15 | rejects invalid or corrupted stored simulations | `frontend/src/utils/weatherPreview.test.mjs` | **PASS** |
| 16 | storage-denied browsers do not break simulated weather actions | `frontend/src/utils/weatherPreview.test.mjs` | **PASS** |

### Notifications

| # | Test case | File | Result |
|---:|---|---|---|
| 1 | loadConfig uses safe defaults when optional environment vars are absent | `services/notification/tests/config.test.mjs` | **PASS** |
| 2 | loadConfig honors Kafka, PostgreSQL and SMTP overrides | `services/notification/tests/config.test.mjs` | **PASS** |
| 3 | notification schema creates idempotent event-recipient delivery records | `services/notification/tests/config.test.mjs` | **PASS** |
| 4 | formats new hazard notification subject, body and recipient | `services/notification/tests/email.test.mjs` | **PASS** |
| 5 | uses Update prefix for a changed hazard and fallback greeting for missing name | `services/notification/tests/email.test.mjs` | **PASS** |
| 6 | escapes untrusted hazard text in HTML without altering plain text | `services/notification/tests/email.test.mjs` | **PASS** |
| 7 | requires all SMTP connection credentials | `services/notification/tests/email.test.mjs` | **PASS** |
| 8 | recognizes transient mailer error codes and temporary SMTP responses | `services/notification/tests/email.test.mjs` | **PASS** |
| 9 | sendEmail returns success on first attempt | `services/notification/tests/email.test.mjs` | **PASS** |
| 10 | sendEmail retries transient failures and eventually succeeds | `services/notification/tests/email.test.mjs` | **PASS** |
| 11 | sendEmail does not retry permanent errors | `services/notification/tests/email.test.mjs` | **PASS** |
| 12 | sendEmail stops after configured number of transient attempts | `services/notification/tests/email.test.mjs` | **PASS** |
| 13 | only active detected and updated events trigger email notifications | `services/notification/tests/notify.test.mjs` | **PASS** |
| 14 | recipient lookup parameterizes the city and deduplicates email identities in SQL | `services/notification/tests/notify.test.mjs` | **PASS** |
| 15 | inactive event never accesses database or mailer | `services/notification/tests/notify.test.mjs` | **PASS** |
| 16 | sends only subscribed users and records sent delivery | `services/notification/tests/notify.test.mjs` | **PASS** |
| 17 | skips recipients already emailed for the same event ID | `services/notification/tests/notify.test.mjs` | **PASS** |
| 18 | failed mail is recorded and processing continues to the next recipient | `services/notification/tests/notify.test.mjs` | **PASS** |

### Warning storage

| # | Test case | File | Result |
|---:|---|---|---|
| 1 | accepts detected, updated and cleared hazard messages | `services/warning-storage/tests/eventStorage.test.mjs` | **PASS** |
| 2 | parses JSON event strings received from Kafka | `services/warning-storage/tests/eventStorage.test.mjs` | **PASS** |
| 3 | rejects malformed JSON and missing required hazard event fields | `services/warning-storage/tests/eventStorage.test.mjs` | **PASS** |
| 4 | maps full hazard event to ordered SQL insert parameters | `services/warning-storage/tests/eventStorage.test.mjs` | **PASS** |
| 5 | defaults optional measurements and status without changing event payload | `services/warning-storage/tests/eventStorage.test.mjs` | **PASS** |
| 6 | persists a Kafka hazard with the same parameterized SQL as the storage worker | `services/warning-storage/tests/eventStorage.test.mjs` | **PASS** |
| 7 | rejects malformed storage messages before issuing a PostgreSQL INSERT | `services/warning-storage/tests/eventStorage.test.mjs` | **PASS** |

### Shared configuration

| # | Test case | File | Result |
|---:|---|---|---|
| 1 | monitored cities have finite Alberta coordinates | `shared/tests/configuration.test.mjs` | **PASS** |
| 2 | user schema seeds monitored city names and enforces subscription uniqueness | `shared/tests/configuration.test.mjs` | **PASS** |
| 3 | hazard storage schema enforces unique events and state location keys | `shared/tests/configuration.test.mjs` | **PASS** |

## Evidence and interpretation

- `UNIT_TEST_OUTPUT.txt` is the complete per-suite TAP transcript (including failures, stack traces, and Node native coverage tables).
- `COVERAGE_REPORT.md` contains source-file and component-level line, branch and function coverage, excluding test files.
- `lcov/*.info` provides machine-readable line/branch/function coverage for each test suite (useful with coverage viewers and CI).
- Unit tests use stubbed dependencies and test modules in isolation; selected Express endpoint checks use a local in-process HTTP server, **not** a live deployed stack.
- **Not verified here:** actual Kafka delivery, PostgreSQL migrations/queries against a live server, Gmail SMTP delivery, Google token validation against Google, OpenRouteService/Open-Meteo live availability, and React browser rendering and interaction. These require separate integration/end-to-end testing.
- Coverage rates only describe production modules loaded by these unit suites. Unimported application files are outside the measured coverage denominator. Coverage of imported modules must not be mistaken for coverage of the complete product.

## Rerun

From project root: `npm test`. For a single component, run `npm test --prefix services/api`, `npm test --prefix services/hazard-detection`, `npm test --prefix frontend`, `npm test --prefix services/notification`, or `npm test --prefix services/warning-storage`.
The test runner requires Node.js 22+ and installed dependencies for the API (`npm ci --prefix services/api`). Other suite files use built-in Node test support; the notification SMTP package is only loaded when a real mailer is started.

The reports are regenerated each time the root test runner is executed. Commit refreshed reports alongside code/test changes if required for your assignment.
