# Weather Sentry — Pseudocode Skeleton

Extreme-weather alert and response system for Alberta (SDG 13).
Stack: React + Leaflet (frontend), Node.js + Express (backend), PostgreSQL (database), Apache Kafka (event broker),
OpenRouteService + OSM (routing), public weather API + simulated feed, email notifications.

## Folder layout

```
weather-sentry/
├── database/   01 → 03   schema, seed data, key queries
├── backend/    00 → 12   setup, event bus, REST API, one file per event service, testing
└── frontend/   00 → 07   setup, app shell, auth, map dashboard, settings, history, live updates
```

## Recommended build order

1. database/01_schema → 02_seed → 03_queries
2. backend/00_project_setup → 01_event_bus_and_topics → 02_rest_api_and_auth
3. backend event services in pipeline order: 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11
4. frontend/00 → 07
5. backend/12_testing (run the simulated flood scenario end to end)

## Core event flow (from the proposal)

```
Weather Data Service      --WeatherDataReceived-->            [weather-data]
Hazard Detection          --FloodDetected / HeatwaveDetected /
                            SevereStormApproaching-->         [hazard-events]
Location Matching         --AffectedUsersIdentified-->        [location-matching-events]
Emergency Resource Svc    --EmergencyResourceUpdated-->       [resource-events]
Recommendation            --SafeSpaceRecommended-->           [recommendation-events]
Routing                   --RouteCalculated-->                [routing-events]
Notification              --AlertDelivered / AlertDeliveryFailed--> [alert-delivery]
Warning Storage           (consumes alert-delivery, writes PostgreSQL)
Map/Dashboard Update      (consumes hazard, recommendation, routing events → pushes to frontend)
```
# 607_Project
