# Weather Sentry — Integration Test Results

**Run started:** 2026-11-27T01:02:12.503Z
**Overall:** PASS
**Individual tests:** 9 passed, 0 failed, 0 not executed.

These are **real PostgreSQL/Kafka integration checks**, not simulated substitutes. `NOT RUN` does not mean passed.

## Suites

| Suite | Status | Notes |
|---|---|---|
| PostgreSQL | PASS |  |
| Kafka | PASS |  |
| Live pipeline (opt-in) | PASS |  |

## Every integration test

| Test case | Result |
|---|---|
| PostgreSQL: creates all production tables and seeds monitored cities | PASS |
| PostgreSQL: detects and records a heat transition, suppresses a duplicate observation | PASS |
| PostgreSQL: storage consumer insertion is idempotent on a repeated Kafka event | PASS |
| PostgreSQL: a later safe observation clears the previous active hazard | PASS |
| PostgreSQL: city subscribers resolve through users, cities and join table | PASS |
| PostgreSQL: notification log prevents duplicate event/recipient pairs | PASS |
| PostgreSQL: invalid observation rolls back all state changes | PASS |
| Kafka: creates an isolated topic and round-trips a typed weather event | PASS |
| Pipeline: synthetic weather HTTP request becomes stored hazard and active warning | PASS |

## Reproduce

```powershell
docker compose up -d --build
$env:WS_ALLOW_INTEGRATION_WRITES = 'yes'
npm run test:integration
# For the live API → Kafka → PostgreSQL pipeline (disposable stack ONLY):
$env:WS_TEST_PIPELINE = '1'
npm run test:integration
```

See `docs/testing/INTEGRATION_AND_BROWSER_TEST_PLAN.md` for isolation, safety and setup details.
