# Step 6 — Alert history

```
STEP 6.1  ON load → GET /api/history

STEP 6.2  Show list (newest first), each item:
    date/time, hazard type + severity icon, region
    location it applied to (Home/Work)
    recommended shelter name
    delivery status badge: Delivered / Failed
    "View route" → /route/:warningId

STEP 6.3  Filters: hazard type, date range
STEP 6.4  Empty state: "You haven't received any alerts yet"
```
