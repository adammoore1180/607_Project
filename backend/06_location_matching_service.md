# Step 6 — Location Matching Service

Consumes: FloodDetected, HeatwaveDetected, SevereStormApproaching (hazard-events, group location-matching-group)
Publishes: AffectedUsersIdentified → location-matching-events

```
STEP 6.1  subscribe(HAZARD_EVENTS, "location-matching-group", handleHazard)

STEP 6.2  FUNCTION handleHazard(event)
    hazard = event.payload

    matches = findUsersInHazardArea(hazard)        -- database/03_queries 3.1
        -- already filters by alert preference + severity
    IF matches is empty → log "no affected users", return

    users = matches mapped to
        { userId, locationId, lat, long, needs, hasVehicle }

    -- one user with two locations in the zone appears twice (one warning per location)

    SPLIT users into batches of e.g. 100   -- keeps Kafka messages small
    FOR each batch:
        publish(LOCATION_MATCHING, "AffectedUsersIdentified",
                { hazardId, hazardType, users: batch },
                correlationId = hazard.id)
```
