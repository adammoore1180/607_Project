# Step 1 — Database schema (PostgreSQL)

Goal: create every table the services and API read/write.
Optional: enable PostGIS so "is this user inside the hazard zone?" and "nearest shelter" become simple SQL.

```
STEP 1.1  CREATE DATABASE weather_sentry
STEP 1.2  (optional) ENABLE EXTENSION postgis

STEP 1.3  TABLE users
    id              PRIMARY KEY
    email           UNIQUE, NOT NULL
    password_hash   NOT NULL
    full_name
    has_vehicle     BOOLEAN DEFAULT false      -- residents without a car get walking/transit routes
    created_at, updated_at

STEP 1.4  TABLE user_locations                  -- a user can register several places (home, work, parent's house)
    id              PRIMARY KEY
    user_id         FK → users.id ON DELETE CASCADE
    label           ("Home", "Work", ...)
    address
    latitude, longitude   (or geom POINT if PostGIS)
    is_primary      BOOLEAN

STEP 1.5  TABLE user_needs                      -- accessibility needs
    user_id         FK → users.id
    wheelchair_access     BOOLEAN
    medical_support       BOOLEAN
    pet_friendly          BOOLEAN
    language_preference
    other_notes

STEP 1.6  TABLE alert_preferences
    user_id         FK → users.id
    hazard_type     ENUM('FLOOD','HEATWAVE','SEVERE_STORM')
    enabled         BOOLEAN
    channel         ENUM('EMAIL','SMS')     -- SMS only if time permits
    min_severity    ENUM('ADVISORY','WATCH','WARNING')

STEP 1.7  TABLE emergency_resources             -- shelters / cooling centres / warming centres
    id              PRIMARY KEY
    name, address, type ('SHELTER','COOLING_CENTRE','EVAC_CENTRE')
    latitude, longitude   (or geom)
    is_open         BOOLEAN
    capacity_total  INT
    capacity_used   INT
    wheelchair_access, medical_support, pet_friendly  BOOLEAN
    supported_hazards  ARRAY of hazard_type
    last_updated

STEP 1.8  TABLE weather_readings                -- raw data for audit/replay
    id, source ('API','SIMULATED'), region, latitude, longitude
    temperature, rainfall_mm, wind_speed_kmh, river_level_m
    observed_at

STEP 1.9  TABLE hazards
    id              PRIMARY KEY
    hazard_type, severity
    region_name
    area            (center lat/long + radius_km, or POLYGON if PostGIS)
    detected_at, expires_at
    status          ('ACTIVE','RESOLVED')
    source_reading_id  FK → weather_readings.id

STEP 1.10 TABLE warnings                        -- one warning per (hazard, user, location)
    id              PRIMARY KEY
    hazard_id       FK → hazards.id
    user_id         FK → users.id
    user_location_id FK → user_locations.id
    resource_id     FK → emergency_resources.id   (recommended shelter)
    created_at

STEP 1.11 TABLE routes
    id              PRIMARY KEY
    warning_id      FK → warnings.id
    travel_mode     ('foot-walking','driving-car','wheelchair')
    distance_m, duration_s
    geometry        (GeoJSON / LINESTRING)
    route_link      (URL the email links to)

STEP 1.12 TABLE alert_deliveries                -- alert history shown to users
    id              PRIMARY KEY
    warning_id      FK → warnings.id
    channel, status ('DELIVERED','FAILED')
    failure_reason
    attempted_at

STEP 1.13 TABLE processed_events                -- idempotency: skip Kafka events already handled
    event_id        PRIMARY KEY
    consumer_name
    processed_at

STEP 1.14 CREATE INDEXES
    user_locations(latitude, longitude) or GIST(geom)
    emergency_resources(is_open), GIST(geom)
    hazards(status), warnings(user_id), alert_deliveries(warning_id)
```
