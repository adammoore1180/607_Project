# Step 3 — Weather Data Service  (PRODUCER → weather-data)

Consumes: nothing (it is the start of the pipeline)
Publishes: WeatherDataReceived

```
STEP 3.1  DEFINE monitored regions
    list of Alberta points: Calgary, Edmonton, Red Deer, Lethbridge, Fort McMurray, ... (name, lat, long)

STEP 3.2  FUNCTION fetchLiveWeather(region)
    call public weather API with region lat/long (axios, API key from env)
    normalize response → { temperature, rainfallMm, windKmh, riverLevelM?, observedAt }
    IF API fails → log, return null (do not crash the loop)

STEP 3.3  FUNCTION loadSimulatedFeed(scenarioName)
    read backend/simulation/<scenarioName>.json
    return list of readings in the same normalized shape

STEP 3.4  FUNCTION processReading(reading, source)
    save to weather_readings (source = 'API' or 'SIMULATED')
    publish(WEATHER_DATA, "WeatherDataReceived", reading + readingId, correlationId = readingId)

STEP 3.5  SCHEDULE live polling
    EVERY 10 minutes:
        FOR each region:
            reading = fetchLiveWeather(region)
            IF reading: processReading(reading, 'API')

STEP 3.6  SIMULATION trigger (called by POST /api/simulate/:scenario)
    readings = loadSimulatedFeed(scenario)
    FOR each reading (optionally with a delay between them to look "live"):
        processReading(reading, 'SIMULATED')
```
