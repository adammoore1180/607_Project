# Step 3 — Key queries the backend will need

Write these once (e.g. in backend/db/repositories) and reuse them across services.

```
QUERY 3.1  findUsersInHazardArea(hazard)
    SELECT users + user_locations + user_needs
    WHERE location is inside hazard.area
          (PostGIS: ST_DWithin(location.geom, hazard.center, hazard.radius)
           or plain SQL: haversine distance <= radius_km)
      AND alert_preferences.hazard_type = hazard.hazard_type
      AND alert_preferences.enabled = true
      AND hazard.severity >= alert_preferences.min_severity

QUERY 3.2  findCandidateShelters(hazardType, userLat, userLong, needs)
    SELECT emergency_resources
    WHERE is_open = true
      AND capacity_used < capacity_total
      AND hazardType IN supported_hazards
      AND (needs.wheelchair_access = false OR wheelchair_access = true)
      AND (needs.medical_support  = false OR medical_support  = true)
      AND (needs.pet_friendly     = false OR pet_friendly     = true)
      AND resource is NOT inside the hazard area itself
    ORDER BY distance to user
    LIMIT 5

QUERY 3.3  upsertEmergencyResource(resource)     -- used by Emergency Resource Service
QUERY 3.4  insertHazard(hazard) / resolveHazard(id) / getActiveHazards()
QUERY 3.5  insertWarning(...) / insertRoute(...)
QUERY 3.6  insertAlertDelivery(warningId, status, reason)
QUERY 3.7  getAlertHistory(userId)
    SELECT warnings JOIN hazards JOIN emergency_resources JOIN routes JOIN alert_deliveries
    WHERE warnings.user_id = userId
    ORDER BY created_at DESC
QUERY 3.8  hasProcessedEvent(eventId, consumer) / markEventProcessed(eventId, consumer)
```
