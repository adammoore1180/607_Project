# Step 10 — Warning Storage Service

Consumes: AlertDelivered, AlertDeliveryFailed (alert-delivery, group warning-storage-group)
Publishes: nothing (end of the pipeline)

```
STEP 10.1 subscribe(ALERT_DELIVERY, "warning-storage-group", handleDeliveryResult)

STEP 10.2 FUNCTION handleDeliveryResult(event)
    IF event.eventType == "AlertDelivered":
        insertAlertDelivery(warningId, channel, 'DELIVERED', null, deliveredAt)
    ELSE IF event.eventType == "AlertDeliveryFailed":
        insertAlertDelivery(warningId, channel, 'FAILED', reason, now)
        -- optional: flag for admin follow-up / retry via another channel

STEP 10.3 Result: GET /api/history can now show
    hazard, date, recommended shelter, route, and whether the alert was delivered
```
