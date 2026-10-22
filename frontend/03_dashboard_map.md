# Step 3 — Dashboard with interactive map (main screen)

```
STEP 3.1  Dashboard page ON load
    hazards   = GET /api/hazards/active
    locations = GET /api/locations
    warnings  = GET /api/warnings/current
    shelters  = GET /api/resources?lat&long&radius   (around primary location)

STEP 3.2  <WeatherMap> (react-leaflet)
    <MapContainer> centred on user's primary location (fallback: Alberta)
    <TileLayer> OpenStreetMap tiles (with attribution)
    LAYER hazards:   circles/polygons coloured by type (flood = blue, heat = orange, storm = purple),
                     opacity by severity, popup with type/severity/expiry
    LAYER locations: user's registered places (home icon)
    LAYER shelters:  markers; green = open with space, grey = closed/full;
                     popup: name, capacity, accessibility icons
    LAYER route:     <Polyline> of the recommended route geometry (if active warning)
    layer toggle control + "centre on me" button (browser geolocation)

STEP 3.3  Side panel / bottom sheet (mobile)
    IF active warning:
        <AlertBanner> hazard + severity
        <ShelterCard> recommended shelter
        <RouteSummary> distance, time, travel mode, "Open directions" button
    ELSE:
        "No active alerts for your locations" + list of nearby open shelters

STEP 3.4  RouteView page (/route/:warningId — opened from email link)
    GET /api/warnings/current → find warningId (or a dedicated GET /api/warnings/:id)
    full-screen map: user location → route polyline → shelter
    shows step summary + external maps link as backup
```
