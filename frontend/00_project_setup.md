# Step 0 — Frontend project setup (React + Leaflet)

```
STEP 0.1  CREATE React app in /frontend (Vite)
STEP 0.2  INSTALL
    react-router-dom          -- pages
    leaflet, react-leaflet    -- map (OpenStreetMap tiles)
    axios                     -- REST calls
    socket.io-client          -- live updates
    a form/validation lib (optional), a small UI/CSS approach (mobile-first)
    dev: vitest + React Testing Library

STEP 0.3  FOLDER structure
    frontend/src/
      api/          axios client + one file per resource (auth, locations, preferences, hazards, history)
      context/      AuthContext, SocketContext
      components/   Map/, AlertBanner, ShelterCard, RouteSummary, LocationForm, NavBar
      pages/        Login, Register, Dashboard, RouteView, Locations, Settings, History
      hooks/        useAuth, useLiveUpdates, useGeolocation
      App.jsx, main.jsx

STEP 0.4  ENV: VITE_API_URL, VITE_SOCKET_URL
```
