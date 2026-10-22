# Step 4 — Hazard Detection Service

Consumes: WeatherDataReceived  (topic weather-data, group hazard-detection-group)
Publishes: FloodDetected | HeatwaveDetected | SevereStormApproaching  → hazard-events

```
STEP 4.1  DEFINE thresholds (config file, so they can be tuned)
    FLOOD:        rainfallMm_24h >= 50   OR riverLevelM >= region.floodLevel
    HEATWAVE:     temperature >= 32 for >= 2 consecutive days  (Environment Canada–style criteria)
    SEVERE_STORM: windKmh >= 90 OR hail flag OR thunderstorm flag
    Severity:     ADVISORY / WATCH / WARNING based on how far over the threshold

STEP 4.2  subscribe(WEATHER_DATA, "hazard-detection-group", handleReading)

STEP 4.3  FUNCTION handleReading(event)
    reading = event.payload
    recent  = load recent readings for this region (needed for multi-day rules like heatwave)

    detected = []
    IF checkFlood(reading, recent)        → detected.add({ type: FLOOD, severity })
    IF checkHeatwave(reading, recent)     → detected.add({ type: HEATWAVE, severity })
    IF checkSevereStorm(reading)          → detected.add({ type: SEVERE_STORM, severity })

    FOR each hazard in detected:
        existing = active hazard of same type in same region
        IF existing AND same/lower severity → skip         -- avoid spamming duplicate alerts
        IF existing AND higher severity     → update severity, continue to publish (escalation)
        ELSE create hazard row:
            area = { center: reading lat/long, radiusKm: by hazard type/severity }
            expiresAt = now + duration by type
        publish(HAZARD_EVENTS, eventTypeFor(hazard.type), hazard, correlationId = hazard.id)
            -- FLOOD → "FloodDetected", HEATWAVE → "HeatwaveDetected", SEVERE_STORM → "SevereStormApproaching"

STEP 4.4  SCHEDULE cleanup
    EVERY 15 min: mark hazards past expiresAt as RESOLVED (dashboard removes them)
```
