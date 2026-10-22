# Step 1 — Event bus (Kafka) — shared by every service

Goal: one small wrapper so every service publishes and consumes the same way.

```
STEP 1.1  DEFINE topic names (constants)
    WEATHER_DATA       = "weather-data"
    HAZARD_EVENTS      = "hazard-events"
    LOCATION_MATCHING  = "location-matching-events"
    RESOURCE_EVENTS    = "resource-events"
    RECOMMENDATION     = "recommendation-events"
    ROUTING            = "routing-events"
    ALERT_DELIVERY     = "alert-delivery"

STEP 1.2  DEFINE event envelope (every event looks like this)
    {
      eventId:       uuid
      eventType:     "FloodDetected" | "WeatherDataReceived" | ...
      occurredAt:    ISO timestamp
      correlationId: id of the original hazard   -- lets you trace one hazard through the whole pipeline
      payload:       { ...event-specific fields }
    }

STEP 1.3  DEFINE payload schemas (validate on publish AND on consume)
    WeatherDataReceived     { readingId, source, region, lat, long, temperature, rainfallMm, windKmh, riverLevelM }
    FloodDetected / HeatwaveDetected / SevereStormApproaching
                            { hazardId, hazardType, severity, region, area, expiresAt }
    AffectedUsersIdentified { hazardId, hazardType, users: [{ userId, locationId, lat, long, needs, hasVehicle }] }
    EmergencyResourceUpdated{ resourceId, isOpen, capacityTotal, capacityUsed, accessibility flags }
    SafeSpaceRecommended    { hazardId, warningId, userId, locationId, resource: {id, name, lat, long}, travelMode }
    RouteCalculated         { hazardId, warningId, userId, routeId, distanceM, durationS, routeLink, geometry }
    AlertDelivered          { warningId, userId, channel, deliveredAt }
    AlertDeliveryFailed     { warningId, userId, channel, reason }

STEP 1.4  FUNCTION createTopics()       -- run once at startup
    FOR each topic: create if missing (partitions = 3, replication = 1 for local dev)

STEP 1.5  FUNCTION publish(topic, eventType, payload, correlationId)
    build envelope
    validate payload against schema
    producer.send(topic, key = correlationId or userId, value = JSON(envelope))
    -- key keeps events for the same hazard/user in order on one partition

STEP 1.6  FUNCTION subscribe(topic(s), groupId, handler)
    consumer joins consumer group groupId
    FOR each message:
        envelope = parse JSON
        IF hasProcessedEvent(envelope.eventId, groupId): skip     -- idempotency
        TRY handler(envelope)
            markEventProcessed(envelope.eventId, groupId)
        CATCH error
            log error, retry up to N times with backoff
            IF still failing → publish to "<topic>.dlq" (dead-letter topic)

STEP 1.7  Consumer group per service (so each service gets its own copy of every event)
    hazard-detection-group, location-matching-group, recommendation-group,
    routing-group, notification-group, warning-storage-group, dashboard-update-group
```
