# Step 12 — Testing (Jest, Supertest, Postman)

```
STEP 12.1 UNIT tests (no Kafka/DB needed — mock them)
    hazard thresholds: each rule fires at / above threshold, not below
    recommendShelter: skips closed, full, inaccessible, in-hazard shelters; picks nearest valid one
    chooseTravelMode: wheelchair / car / walking
    buildAlertMessage: includes shelter, route link, fallback text when no shelter
    event schema validation rejects bad payloads

STEP 12.2 API tests (Supertest + test database)
    register → login → add location → update needs → GET /history
    protected routes return 401 without token
    users cannot edit other users' locations

STEP 12.3 INTEGRATION test — full Calgary flood scenario (docker-compose up)
    1. seed database (database/02_seed)
    2. POST /api/simulate/calgary_flood
    3. WAIT until alert_deliveries has rows (poll with timeout)
    4. ASSERT
       - one hazard of type FLOOD in Calgary
       - Alex and Priya got warnings; Sam (Red Deer) did NOT
       - Alex's shelter is wheelchair accessible and route mode = "wheelchair"
       - each warning has a route and an AlertDelivered row
       - every event in the chain shares the same correlationId

STEP 12.4 FAILURE tests
    weather API down → service keeps running
    ORS fails → fallback link used, alert still sent
    SMTP fails → AlertDeliveryFailed stored
    same event delivered twice → only one warning (idempotency)
    shelter closes mid-hazard → EmergencyResourceUpdated changes later recommendations

STEP 12.5 Postman collection for every REST endpoint (commit it to the repo)
```
