# Weather Sentry: Test Plan and Complete Test Case Inventory

**Project:** Weather Sentry (ENSF 607)
**Status:** Automated suites passed in the developer's local environment.

## 1. Purpose and scope

Verify that Weather Sentry recognizes weather hazards, handles missing and invalid observations safely, manages hazard-state transitions, preserves event-delivery intent, rejects invalid or unauthorized API requests, and formats dashboard data correctly. The inventory below describes the actual test cases in the supplied source files, not proposed tests. The reported results come from the developer's terminal outputs, not an independent run against a deployed system.

## 2. Test strategy

- **Unit tests:** Hazard classification, boundaries, transitions, event conversion, and frontend data transformations.
- **Component / HTTP tests:** Local ephemeral Express listener checks response codes and validation/authentication rejection paths without requiring a running Kafka broker or PostgreSQL database.
- **Persistence tests with fakes:** Simulated database client and publisher verify transaction/outbox control flow. These are **not** live database or broker integration tests.
- **Manual end-to-end scenario:** A separate procedure for checking API → Kafka → hazard detection → persistence → API/frontend using running infrastructure; not yet executed or marked passed.

**Selection rationale:** Prioritize safety-relevant decisions and boundaries, uncertainty from missing data, idempotency, ordering, failure recovery, security validation, and transformations used by the UI.

## 3. Automated execution summary

| Test suite | Test file(s) | Passed | Failed | Status |
| --- | --- | ---: | ---: | --- |
| Hazard detection, transitions, processing and persistence | Five `services/hazard-detection/*.test.mjs` files | 44 | 0 | Passed |
| API HTTP | `services/api/tests/http.test.mjs` | 16 | 0 | Passed |
| Frontend data utilities | `frontend/src/utils/dashboardData.test.mjs` | 4 | 0 | Passed |
| **Total** | **Seven automated test files** | **64** | **0** | **All reported tests passed** |

**Note:** A conditional dependency-check test exists in the API test source, but it is only registered when required modules cannot be imported. It was **not** among the 16 executed API tests and is **not** counted in the 64.

### Commands (run from the repository root)

```powershell
npm --prefix services/hazard-detection test
npm --prefix services/api test
npm --prefix frontend test
```

Install package dependencies first where needed (`npm --prefix services/api ci`). The API and frontend `package.json` files must define their respective `test` scripts. Node's built-in `node:test` runner is used for these suites.

## 4. Complete automated test case inventory

Each row represents **one registered, executed automated test**, even when that test checks several input values or assertions. The **Expected behavior** column is a concise oracle; the source test is authoritative for the exact assertions.

### 4.1 Hazard detection: core rules (13 tests)

**Source:** `services/hazard-detection/detectHazards.test.mjs`

| ID | Automated test case | Expected behavior | Result |
| --- | --- | --- | --- |
| HD-01 | Detects extreme heat | An extreme-heat hazard is returned | Pass |
| HD-02 | Detects extreme cold | An extreme-cold hazard is returned | Pass |
| HD-03 | Detects high wind | A high-wind hazard is returned | Pass |
| HD-04 | Detects multiple simultaneous hazards | Multiple qualifying hazards are returned together | Pass |
| HD-05 | Returns an empty array for normal weather | No hazards are returned for normal weather | Pass |
| HD-06 | Detects heat exactly at the threshold | Heat is detected at its exact threshold | Pass |
| HD-07 | Does not detect heat below the threshold | Heat is not detected below threshold | Pass |
| HD-08 | Detects cold exactly at the threshold | Cold is detected at its exact threshold | Pass |
| HD-09 | Detects wind exactly at the threshold | Wind is detected at its exact threshold | Pass |
| HD-10 | Rejects nonnumeric temperature | Nonnumeric temperature is rejected | Pass |
| HD-11 | Rejects missing location | Missing location is rejected | Pass |
| HD-12 | Rejects negative wind speed | Negative wind speed is rejected | Pass |
| HD-13 | Rejects invalid observation timestamp | Invalid observation timestamp is rejected | Pass |

### 4.2 Hazard detection: extended rules (15 tests)

**Source:** `services/hazard-detection/extendedHazards.test.mjs`

| ID | Automated test case | Expected behavior | Result |
| --- | --- | --- | --- |
| HX-01 | snowfall below watch / at watch / below warning / at warning | 14.9 cm: clear; 15 and 24.9 cm: watch; 25 cm: warning | Pass |
| HX-02 | flood rainfall below watch / at watch / below warning / at warning | 29.9 mm: clear; 30 and 59.9 mm: watch; 60 mm: warning | Pass |
| HX-03 | missing rainfall must be unknown, not clear | Absent rainfall forecast is unknown, not clear | Pass |
| HX-04 | missing snowfall must be unknown, not clear | Absent snowfall forecast is unknown, not clear | Pass |
| HX-05 | fire-weather watch requires warm, dry, windy and low-rain conditions | Warm, dry, windy, low-rain conditions produce an active watch | Pass |
| HX-06 | fire-weather reaches warning at stronger thresholds | Stronger fire-weather inputs produce warning severity | Pass |
| HX-07 | missing humidity makes fire-weather assessment unknown | Missing humidity produces unknown fire-weather status | Pass |
| HX-08 | rainfall at fire-risk exclusion boundary prevents fire warning | Rain at exclusion boundary prevents fire-weather warning | Pass |
| HX-09 | blizzard duration at four hours triggers warning | 3 hours is clear; 4 hours produces warning severity | Pass |
| HX-10 | weather codes 66 and 67 indicate freezing rain | Weather codes 66 and 67 produce freezing-rain watch | Pass |
| HX-11 | codes 95, 96 and 99 indicate thunderstorms | Codes 95, 96 and 99 produce active thunderstorm indication | Pass |
| HX-12 | hail stays unknown unless source explicitly supports hail codes | Hail is unknown without source support; supported code produces watch | Pass |
| HX-13 | non-hail code is clear when hail coding is supported | Non-hail code is clear when hail-code support is explicit | Pass |
| HX-14 | multiple independent hazards are returned without dropping any | Heat, wind, snowfall and flood hazards all appear | Pass |
| HX-15 | omitted optional measurements never create a false hazard | Missing optional measurements do not produce false active hazards | Pass |

### 4.3 Hazard transitions (5 tests)

**Source:** `services/hazard-detection/hazardTransitions.test.mjs`

| ID | Automated test case | Expected behavior | Result |
| --- | --- | --- | --- |
| TR-01 | first high wind generates a warning | First qualifying wind observation produces warning | Pass |
| TR-02 | unchanged high wind generates no duplicate | Repeated unchanged wind does not produce duplicate transition | Pass |
| TR-03 | high wind clearing generates one event | Wind returning to safe level produces one clear event | Pass |
| TR-04 | a cleared hazard can activate again | Wind can reactivate after clearing | Pass |
| TR-05 | severity increases produce an update | Severity escalation produces an update | Pass |

### 4.4 Weather-event processing (3 tests)

**Source:** `services/hazard-detection/processWeatherEvent.test.mjs`

| ID | Automated test case | Expected behavior | Result |
| --- | --- | --- | --- |
| EV-01 | Converts a weather event into hazard events | Valid weather event is converted to hazard events | Pass |
| EV-02 | Produces no events when no hazards exist | Safe observation produces no hazard events | Pass |
| EV-03 | Rejects an event with the wrong type | Incorrect event type is rejected | Pass |

### 4.5 State persistence and outbox (8 tests)

**Source:** `services/hazard-detection/statePersistence.test.mjs`

| ID | Automated test case | Expected behavior | Result |
| --- | --- | --- | --- |
| DB-01 | new high wind persists state and one outbox message atomically | First high-wind transition persists state and one outbox message within transaction | Pass |
| DB-02 | same timestamp and same risk state is skipped without publishing | Same timestamp and risk state is skipped without new outbox message | Pass |
| DB-03 | older weather reading is ignored | Older observation is ignored | Pass |
| DB-04 | unchanged active hazard does not produce duplicate outbox alerts | Unchanged active hazard produces no duplicate outbox alert | Pass |
| DB-05 | database failure rolls back transaction and releases client | Database error triggers rollback and client release | Pass |
| DB-06 | missing rain data does not clear a previously active flood hazard | Unknown rainfall does not clear active flood hazard | Pass |
| DB-07 | outbox marks a message published only after Kafka send succeeds | Outbox record is marked published only after successful Kafka send | Pass |
| DB-08 | outbox preserves pending item if Kafka publish fails | Failed Kafka send leaves outbox item pending | Pass |

### 4.6 API HTTP validation and access control (16 tests)

**Source:** `services/api/tests/http.test.mjs`

| ID | Automated test case | Expected behavior | Result |
| --- | --- | --- | --- |
| API-01 | health endpoint returns service status | GET health returns 200 with expected status and service | Pass |
| API-02 | invalid wind speed returns 400 before Kafka is contacted | Negative wind is rejected with HTTP 400 before Kafka access | Pass |
| API-03 | empty location returns 400 | Blank location is rejected with HTTP 400 | Pass |
| API-04 | missing temperature returns 400 | Missing temperature is rejected with HTTP 400 | Pass |
| API-05 | humidity over 100 percent returns 400 | Humidity above 100 is rejected with HTTP 400 | Pass |
| API-06 | negative rainfall forecast returns 400 | Negative forecast rain is rejected with HTTP 400 | Pass |
| API-07 | noninteger weather code returns 400 | Noninteger weather code is rejected with HTTP 400 | Pass |
| API-08 | invalid hail-supported flag returns 400 | Nonboolean hail-support flag is rejected with HTTP 400 | Pass |
| API-09 | profile endpoint without token returns 401 | GET /api/me without JWT returns HTTP 401 | Pass |
| API-10 | profile endpoint with invalid JWT returns 401 | Invalid JWT returns HTTP 401 | Pass |
| API-11 | profile endpoint with expired JWT returns 401 | Expired JWT returns HTTP 401 | Pass |
| API-12 | malformed Google sign-in request returns 400 | Malformed Google credential returns HTTP 400 | Pass |
| API-13 | profile rejects city outside supported list before database update | Unsupported city is rejected with HTTP 400 before DB update | Pass |
| API-14 | profile rejects latitude above 90 before database update | Latitude above 90 is rejected with HTTP 400 | Pass |
| API-15 | profile requires latitude and longitude together | Providing latitude without longitude is rejected with HTTP 400 | Pass |
| API-16 | unknown endpoint returns 404 | Unknown route returns HTTP 404 | Pass |

### 4.7 Frontend data utilities (4 tests)

**Source:** `frontend/src/utils/dashboardData.test.mjs`

| ID | Automated test case | Expected behavior | Result |
| --- | --- | --- | --- |
| FE-01 | city filter is case-insensitive and handles missing values | City filtering is case-insensitive and tolerates missing values | Pass |
| FE-02 | only numeric known measurements are displayed | Only numeric, known measurements are displayed | Pass |
| FE-03 | merges multiple hazards originating from the same weather observation | Hazards from the same observation are merged | Pass |
| FE-04 | returns null when no measured hazard data exist | No measured hazard data returns null | Pass |

## 5. Manual end-to-end integration scenario

This is a **test procedure**, not an assertion that the scenario has passed.

**Prerequisites:** Copy/configure `.env`, bring up all applicable Docker Compose services and verify PostgreSQL/Kafka are healthy. Follow README setup instructions. Use a clean *development* database; never reset a production database for testing.

1. Send a valid demo weather request to `POST http://localhost:3001/api/weather/demo`:

   ```bash
   curl -i -X POST http://localhost:3001/api/weather/demo \
     -H 'Content-Type: application/json' \
     -d '{"location":"Calgary","temperatureC":38,"windSpeedKmh":80}'
   ```

   **Expected:** HTTP 202 with `status: queued` and an event ID.
2. Inspect the API and hazard-detection logs. **Expected:** The observation is published and hazard-detection processes it into heat and wind transitions (assuming no matching hazards are already active in the test database).
3. Query `GET http://localhost:3001/api/warnings`. **Expected:** The active hazard list eventually includes `Extreme heat` and `High wind` for Calgary, with `source: postgres` in the response. Event processing is asynchronous; poll for a bounded period rather than expecting immediate arrival.
4. Query `GET http://localhost:3001/api/history`. **Expected:** Corresponding hazard events are present after the storage consumer processes them.
5. Submit the same dangerous conditions again with a new observation timestamp. **Expected:** No second detection notification for hazards whose active state/severity did not change. Note that a new observation is not the same thing as a duplicate event ID.
6. Submit `temperatureC:20, windSpeedKmh:15` for Calgary. **Expected:** Previously active heat/wind hazards clear and are no longer returned by the active warnings endpoint after processing.
7. With an isolated test database, simulate a Kafka interruption during publish and recovery. **Expected:** Pending records remain unacknowledged until successfully sent. This step has not been automatically tested against a real broker.


## 6. Known coverage gaps and limitations

- API positive-path (`202`), verified Google sign-in, and successful user profile persistence require injectable/test dependencies or live services; not implemented as automated integration tests here.
- PostgreSQL unique constraints, isolation, and real transactions are **not** proven by fake-client tests; use Docker-backed integration tests to verify them.
- Kafka broker reconnect behavior and full pipeline delivery have **not** been executed in this test package.
- `services/api/src/app.js` defines the demo weather POST route twice. This test-only change deliberately does not alter production routing, but the duplicate should be cleaned up in a separate change.
- UI browser end-to-end testing and routing/recommendation/notification coverage are still future work.

## 7. Maintenance and reporting

When tests are added or changed, update this inventory from the actual `test(...)` registrations and record the latest run date, environment, pass/fail counts, and any skipped tests. Keep manual and simulated-dependency results separate from verified live integration results. Do not mark unexecuted scenarios as passed.
