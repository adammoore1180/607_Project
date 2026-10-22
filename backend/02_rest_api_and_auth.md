# Step 2 — REST API + authentication (Express)

The REST API serves the React app. It does NOT run the alert pipeline — that is all Kafka.

```
STEP 2.1  server.js
    app = express()
    use helmet, cors(frontend origin), json body parser, request logger
    mount routers under /api
    attach socket.io to the same HTTP server (used by Dashboard Update, step 11)
    global error handler → { error: message } with proper status codes
    listen on PORT

STEP 2.2  Auth middleware
    FUNCTION requireAuth(req)
        read "Authorization: Bearer <token>"
        verify JWT with JWT_SECRET
        IF invalid → 401
        req.userId = token.sub

STEP 2.3  Auth routes
    POST /api/auth/register   { email, password, fullName }
        validate input
        IF email exists → 409
        hash password (bcrypt)
        insert user, create default alert_preferences + empty user_needs
        return JWT
    POST /api/auth/login      { email, password }
        find user, compare hash → IF wrong → 401
        return JWT
    GET  /api/auth/me         (requireAuth) → profile

STEP 2.4  Location routes (requireAuth)
    GET    /api/locations                 → list my locations
    POST   /api/locations   { label, address, lat?, long? }
        IF no lat/long → geocode address (OpenRouteService geocode API)
        insert user_location
    PUT    /api/locations/:id             → update (only if it belongs to me)
    DELETE /api/locations/:id

STEP 2.5  Preferences & needs routes (requireAuth)
    GET/PUT /api/preferences    → per-hazard enabled, channel, min_severity
    GET/PUT /api/needs          → wheelchair, medical, pet, language, has_vehicle

STEP 2.6  Map data routes
    GET /api/hazards/active                → active hazard zones (GeoJSON)
    GET /api/resources?lat&long&radius     → shelters near a point
    GET /api/warnings/current (requireAuth)→ my active warnings with shelter + route geometry
    GET /api/history (requireAuth)         → getAlertHistory(userId)

STEP 2.7  Admin / demo routes (protect with admin role)
    POST /api/simulate/:scenario           → triggers Weather Data Service with a simulated feed
    POST /api/resources/:id/status         → change shelter open/capacity (feeds step 5)
```
