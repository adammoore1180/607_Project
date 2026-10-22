# Step 11 — Map/Dashboard Update Service  (Kafka → WebSocket → React)

Consumes: hazard-events, recommendation-events, routing-events (group dashboard-update-group)
Publishes: nothing to Kafka — pushes to connected browsers via socket.io

```
STEP 11.1 SOCKET setup (in server.js)
    ON client connect:
        verify JWT sent in handshake → socket.userId (anonymous allowed for public hazard view)
        join room "public"
        IF logged in: join room "user:<userId>"

STEP 11.2 subscribe([HAZARD_EVENTS, RECOMMENDATION, ROUTING], "dashboard-update-group", handleDashboardEvent)

STEP 11.3 FUNCTION handleDashboardEvent(event)
    SWITCH event.eventType
        CASE "FloodDetected", "HeatwaveDetected", "SevereStormApproaching":
            io.to("public").emit("hazard:new", { hazardId, type, severity, area })
        CASE "SafeSpaceRecommended":
            io.to("user:" + userId).emit("shelter:recommended", { warningId, resource })
        CASE "RouteCalculated":
            io.to("user:" + userId).emit("route:ready", { warningId, geometry, distanceM, durationS })

STEP 11.4 When a hazard is RESOLVED (step 4.4) → io.to("public").emit("hazard:resolved", { hazardId })
```
