# Step 8 — Routing Service  (OpenRouteService + OSM)

Consumes: SafeSpaceRecommended (recommendation-events, group routing-group)
Publishes: RouteCalculated → routing-events

```
STEP 8.1  subscribe(RECOMMENDATION, "routing-group", handleRecommendation)

STEP 8.2  FUNCTION handleRecommendation(event)
    { warningId, from, resource, travelMode } = event.payload

    IF resource is null:
        publish RouteCalculated with route = null    -- Notification still sends a warning without a route
        return

    route = calculateRoute(from, resource, travelMode)

    IF route failed:
        fall back to straight-line distance + Google/OSM directions link built from coordinates

    routeLink = FRONTEND_URL + "/route/" + warningId     -- opens the map page with this route
    routeRow  = insertRoute(warningId, travelMode, route.distanceM, route.durationS, route.geometry, routeLink)

    publish(ROUTING, "RouteCalculated",
            { hazardId, warningId, userId, routeId: routeRow.id,
              distanceM, durationS, routeLink, geometry, resource },
            correlationId = hazardId)

STEP 8.3  FUNCTION calculateRoute(from, to, profile)
    POST https://api.openrouteservice.org/v2/directions/{profile}/geojson
         body: coordinates [[from.long, from.lat], [to.long, to.lat]]
         header: Authorization = ORS_API_KEY
    optional: pass "avoid_polygons" = active hazard areas, so routes avoid flooded zones
    RETURN { distanceM, durationS, geometry (GeoJSON LineString) }
    handle rate limits (HTTP 429) → wait + retry
```
