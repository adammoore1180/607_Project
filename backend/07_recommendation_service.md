# Step 7 — Recommendation Service  (select and rank shelters)

Consumes: AffectedUsersIdentified (location-matching-events) AND EmergencyResourceUpdated (resource-events)
          group recommendation-group
Publishes: SafeSpaceRecommended → recommendation-events

```
STEP 7.1  KEEP an in-memory shelter cache
    ON startup: cache = load all emergency_resources from DB

STEP 7.2  subscribe(RESOURCE_EVENTS, "recommendation-group", handleResourceUpdate)
    FUNCTION handleResourceUpdate(event)
        cache[event.payload.resourceId] = event.payload
        -- optional: if a shelter recommended to users in an ACTIVE hazard just closed or filled,
        --           re-run recommendation for those users (re-route them)

STEP 7.3  subscribe(LOCATION_MATCHING, "recommendation-group", handleAffectedUsers)

STEP 7.4  FUNCTION handleAffectedUsers(event)
    { hazardId, hazardType, users } = event.payload
    FOR each user in users:
        best = recommendShelter(user, hazardType, hazardId)
        IF best is null:
            create warning with resource_id = null      -- still warn them, with "no shelter available" message
        ELSE:
            warning = insertWarning(hazardId, user.userId, user.locationId, best.id)
        travelMode = chooseTravelMode(user)
        publish(RECOMMENDATION, "SafeSpaceRecommended",
                { hazardId, warningId, userId, locationId, from: user lat/long, resource: best, travelMode },
                correlationId = hazardId)

STEP 7.5  FUNCTION recommendShelter(user, hazardType, hazardId)
    -- FILTER (hard rules)
    candidates = cache values WHERE
        isOpen
        AND capacityUsed < capacityTotal
        AND hazardType in supportedHazards
        AND meets every user need (wheelchair / medical / pet)
        AND NOT inside the hazard area
    IF candidates empty → return null

    -- SCORE (soft rules), lower = better
    FOR each c in candidates:
        distanceKm     = haversine(user, c)
        freeRatio      = (capacityTotal - capacityUsed) / capacityTotal
        score = w1 * distanceKm
              - w2 * freeRatio
              + (user.hasVehicle ? 0 : w3 * distanceKm)    -- no car → distance matters even more
    RETURN candidate with lowest score

STEP 7.6  FUNCTION chooseTravelMode(user)
    IF user.needs.wheelchair_access → "wheelchair"
    ELSE IF user.hasVehicle         → "driving-car"
    ELSE                            → "foot-walking"
```
