# Step 7 — Live updates (socket.io client)

Connects to backend step 11 so the map changes without refreshing.

```
STEP 7.1  SocketContext
    ON login (or app load as guest): socket = connect(VITE_SOCKET_URL, auth: { token })
    ON logout: socket.disconnect()

STEP 7.2  useLiveUpdates() hook (used by Dashboard)
    socket.on("hazard:new", hazard)            → add/replace hazard on map
    socket.on("hazard:resolved", { hazardId }) → remove hazard from map
    socket.on("shelter:recommended", data)     → show AlertBanner + ShelterCard,
                                                 play sound / browser notification (if permitted)
    socket.on("route:ready", data)             → draw route polyline, update RouteSummary
    cleanup: remove listeners on unmount

STEP 7.3  Resilience
    on reconnect → re-fetch GET /api/hazards/active and /api/warnings/current (catch anything missed)
    show small "offline / reconnecting" indicator
```
