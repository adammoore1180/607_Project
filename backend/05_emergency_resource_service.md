# Step 5 — Emergency Resource Service  (simulated shelter feed)

Consumes: nothing from Kafka (reads a simulated feed + admin API)
Publishes: EmergencyResourceUpdated → resource-events

```
STEP 5.1  FUNCTION loadShelterFeed()
    read backend/simulation/shelters.json (or a randomized generator)
    each item: { id, name, isOpen, capacityTotal, capacityUsed, accessibility flags, lat, long }

STEP 5.2  FUNCTION applyUpdate(resource)
    existing = find resource by id
    IF nothing changed → return                -- only publish real changes
    upsertEmergencyResource(resource)
    publish(RESOURCE_EVENTS, "EmergencyResourceUpdated", resource, correlationId = resource.id)

STEP 5.3  SCHEDULE feed polling
    EVERY 5 min: FOR each item in loadShelterFeed(): applyUpdate(item)

STEP 5.4  SIMULATE realistic changes (for the demo)
    during an active hazard, randomly increase capacity_used, occasionally close a shelter
    → shows Recommendation reacting to EmergencyResourceUpdated

STEP 5.5  Admin endpoint POST /api/resources/:id/status calls applyUpdate() directly
```
