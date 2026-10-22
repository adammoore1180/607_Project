# Step 9 — Notification Service  (email; SMS if time permits)

Consumes: RouteCalculated (routing-events, group notification-group)
Publishes: AlertDelivered | AlertDeliveryFailed → alert-delivery

```
STEP 9.1  CONFIGURE mail transport (nodemailer + SMTP credentials from env, or a test inbox like Mailtrap/Ethereal)

STEP 9.2  subscribe(ROUTING, "notification-group", handleRouteCalculated)

STEP 9.3  FUNCTION handleRouteCalculated(event)
    data    = event.payload
    user    = load user (email, name, language, channel preference)
    hazard  = load hazard
    message = buildAlertMessage(user, hazard, data.resource, data)

    TRY
        sendEmail(user.email, message.subject, message.html, message.text)
        publish(ALERT_DELIVERY, "AlertDelivered",
                { warningId, userId, channel: "EMAIL", deliveredAt: now },
                correlationId = hazardId)
    CATCH error
        retry up to 3 times with backoff
        IF still failing:
            publish(ALERT_DELIVERY, "AlertDeliveryFailed",
                    { warningId, userId, channel: "EMAIL", reason: error.message },
                    correlationId = hazardId)

STEP 9.4  FUNCTION buildAlertMessage(user, hazard, shelter, route)
    subject: "[{severity}] {hazardType} alert for {region} — go to {shelter.name}"
    body:
        what is happening + when it expires
        recommended shelter: name, address, accessibility features, open status
        route: distance, estimated time, travel mode, link to routeLink
        IF no shelter: "No open shelter found nearby — call 211 / follow local authority instructions"
        IF route failed: plain directions link only
    keep it short and readable on a phone; include plain-text version

STEP 9.5  (stretch) SMS channel: same flow with an SMS provider, shorter text with the route link
```
