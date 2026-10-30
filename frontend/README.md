# Weather Sentry frontend dashboard

React + Vite + React Router + React Leaflet. The overview uses the **existing Express API**.

## Start

From the repository root, with Docker services running:

```bash
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open <http://localhost:5173/> for the dashboard or <http://localhost:5173/warnings> to send a synthetic weather event to Kafka. The Vite proxy forwards `/api` requests to Express on port 3001 (or `API_PROXY_TARGET` when set).

## Data flow and API contract

- `GET /api/warnings` → `{data: [{ id, hazardType, location, temperatureC, windSpeedKmh, observedAt }]}`. The most recent relevant hazard observation provides the weather snapshot; **this is not a real-time weather feed**. Count is limited to the 30 latest records across Alberta.
- `GET /api/shelters` → `{data: [{ id, name, city, isOpen, capacity, accessible, latitude, longitude, locationSource }]}`. Included sample coordinates are **synthetic for visual demonstrations** and may not correspond to actual facilities.
- `POST /api/weather/demo` queues synthetic observations through Kafka. Demo controls are on the Warnings page.

The dashboard refreshes the first two endpoints every 45 seconds and when Refresh is clicked. If the API is offline, panels show errors or empty states instead of fictional values. Calgary and Edmonton are the only city filters currently offered.

### Map considerations

- OpenStreetMap serves background map tiles; check its tile usage policy before production deployment.
- Shelter markers render only when backend coordinates are valid. The demo API now supplies coordinates for **fictional** map markers.
- Hazard detections are attached to approximate city centers, not accurate hazard polygons. There is no route rendering until the Routing Service supplies actual geometry.
- To show live weather, add a proper Weather Data Service and a read endpoint, then replace the hazard-derived weather snapshot; do not call the public weather provider directly from the browser.

### Build

```bash
npm --prefix frontend run build
```

**Safety:** This is an educational prototype, not an official weather warning or shelter-finding service.

