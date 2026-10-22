# Step 4 — Manage registered locations

```
STEP 4.1  ON load → GET /api/locations → show list (label, address, primary badge)

STEP 4.2  Add location form
    label (Home / Work / Other)
    address text  OR  "use my current location" (browser geolocation)  OR  click on a small map
    "set as primary" checkbox
    submit → POST /api/locations → refresh list + show on mini-map

STEP 4.3  Edit → PUT /api/locations/:id
STEP 4.4  Delete → confirm dialog → DELETE /api/locations/:id
STEP 4.5  Validation: must have at least one location to receive alerts (show hint if empty)
```
