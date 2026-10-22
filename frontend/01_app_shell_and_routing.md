# Step 1 — App shell, routing, API client

```
STEP 1.1  App.jsx
    wrap app in <AuthProvider> and <SocketProvider>
    ROUTES
        /login            → Login
        /register         → Register
        /                 → Dashboard        (protected)
        /route/:warningId → RouteView        (protected; this is the link inside the email)
        /locations        → Locations        (protected)
        /settings         → Settings         (protected)
        /history          → History          (protected)
    <ProtectedRoute>: IF not logged in → redirect to /login (remember where they were going)

STEP 1.2  NavBar
    mobile: bottom tab bar (Map, Locations, Settings, History) — big tap targets
    desktop: top bar
    always-visible red AlertBanner when the user has an active warning

STEP 1.3  api/client.js
    axios instance with baseURL = VITE_API_URL
    request interceptor: attach "Authorization: Bearer <token>"
    response interceptor: IF 401 → logout + redirect to /login
```
