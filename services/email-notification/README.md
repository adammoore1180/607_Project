# Email Notification Service

Sends an email alert to subscribed users whenever Weather Sentry detects a hazard.
It is a separate worker, like `hazard-detection` and `warning-storage`, so **no existing
file in the project was changed** to add it.

```mermaid
flowchart LR
    HD["hazard-detection"] -->|"HazardDetected"| T[["Kafka<br/>hazards.detected"]]
    T --> WS["warning-storage<br/>(unchanged)"]
    T -->|"own consumer group"| EN["email-notification"]
    EN -->|"who follows this city?"| DB[("PostgreSQL<br/>notification_subscribers")]
    EN -->|"claim once per alert + person"| LOG[("email_notifications<br/>email_delivery_attempts")]
    EN -->|"SMTP / SendGrid / Resend"| MAIL["Subscriber inbox"]
```

## What it does

| Requirement | How it is met |
| --- | --- |
| Email provider integration | `src/providers/`: SMTP via **Nodemailer**, **SendGrid** and **Resend** HTTP APIs, plus a `console` provider for development. Chosen with `EMAIL_PROVIDER`. |
| Reusable email service | `src/emailService.mjs`: `EmailService.send({ to, subject, html, text })` validates, retries and logs. It knows nothing about weather, so any feature can reuse it. |
| Templates per notification type | `src/templates/`: separate templates for Extreme heat, Extreme cold and High wind, plus a generic fallback and a test email. HTML and plain-text versions. |
| Automatic sending on severe alerts | `src/kafkaConsumer.mjs` listens to `hazards.detected`; every detection triggers `NotificationService.handleHazardEvent`. |
| Email content | Alert title and severity level (Moderate / Severe / Extreme), location, weather conditions and description, date and time (Alberta time), and recommended safety precautions. |
| Only registered users with email alerts on | Recipients come from `notification_subscribers` where `email_notifications_enabled` is true and the user follows that city (an empty list means all cities). |
| Error handling for failed delivery | Failures are classified as temporary or permanent, stored with the error message, and never crash the worker or block the Kafka topic. |
| Credentials in environment variables | All settings come from `.env` (git-ignored). Secrets are masked in logs. |
| Retries for temporary failures | `src/retry.mjs`: exponential backoff with jitter (`EMAIL_MAX_ATTEMPTS`, default 3). Respects `Retry-After`. SMTP 4xx, HTTP 408/429/5xx and network errors are retried; bad logins, bad addresses and 5xx rejections are not. |
| No duplicate notifications | A unique `(dedupe_key, recipient_email)` row is claimed atomically in Postgres before sending. The key is `sourceEventId + hazard type`, so Kafka redelivery, reprocessing and parallel copies of the same alert still send once. Resend also gets an `Idempotency-Key`. An optional time window (`EMAIL_DEDUP_WINDOW_MINUTES`) can also suppress repeats for the same city and hazard. |
| Logging of attempts and outcomes | Every attempt is written to `email_delivery_attempts` (attempt number, outcome, status code, error) and to JSON logs (`email.attempt.succeeded`, `email.attempt.failed_will_retry`, `notification.sent`, `notification.failed`, `notification.duplicate_skipped`). |

## Folder layout

```text
email-notification/
  src/
    index.mjs                 starts everything, graceful shutdown
    config.mjs                reads and validates environment variables
    logger.mjs                JSON logs with secrets masked
    kafkaConsumer.mjs         consumes hazards.detected
    notificationService.mjs   who to email, dedupe, send, record outcome
    emailService.mjs          reusable send-with-retry
    retry.mjs                 exponential backoff
    alerts.mjs                severity, description, safety precautions
    templates/                email layout + one template per hazard type
    providers/                smtp, sendgrid, resend, console + error classification
    db/schema.mjs             3 new tables (CREATE TABLE IF NOT EXISTS)
    db/repository.mjs         all SQL
    http/app.mjs              admin API: subscribers + delivery history
  test/                       node:test unit tests (no Kafka or Postgres needed)
  docker-compose.email.yml    adds this service + Mailpit without editing docker-compose.yml
  Dockerfile
  .env.example
```

## Run it with Docker

1. Create the settings file (defaults send to a local Mailpit test inbox):

   ```bash
   cp services/email-notification/.env.example services/email-notification/.env
   ```

   PowerShell: `Copy-Item services/email-notification/.env.example services/email-notification/.env`

2. Start the whole stack plus this service, from the project root:

   ```bash
   docker compose -f docker-compose.yml -f services/email-notification/docker-compose.email.yml up -d --build
   ```

3. Add yourself as a subscriber (all cities):

   ```bash
   curl -X POST http://localhost:3002/subscribers \
     -H "Content-Type: application/json" \
     -d '{"email":"you@example.com","name":"Eze","locations":[]}'
   ```

   PowerShell:

   ```powershell
   Invoke-RestMethod -Method Post -Uri http://localhost:3002/subscribers -ContentType "application/json" `
     -Body '{"email":"you@example.com","name":"Eze","locations":["Calgary"]}'
   ```

4. Trigger a hazard: open http://localhost:5173/warnings and send `Calgary`, `38` °C, `80` km/h.
5. Open **http://localhost:8025** (Mailpit). Two emails arrive: Extreme heat and High wind.
6. See the delivery log: http://localhost:3002/notifications

Logs: `docker compose -f docker-compose.yml -f services/email-notification/docker-compose.email.yml logs -f email-notification`

### Sending real emails

Set `EMAIL_PROVIDER` and its credentials in `services/email-notification/.env`, then restart the service:

| Provider | Settings |
| --- | --- |
| Gmail (SMTP) | `EMAIL_PROVIDER=smtp`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=you@gmail.com`, `SMTP_PASS=<app password>` |
| SendGrid | `EMAIL_PROVIDER=sendgrid`, `SENDGRID_API_KEY=...`, `EMAIL_FROM` must be a verified sender |
| Resend | `EMAIL_PROVIDER=resend`, `RESEND_API_KEY=...`, `EMAIL_FROM` must use a verified domain (or `onboarding@resend.dev` for testing) |

Check the settings with a test email: `POST http://localhost:3002/notifications/test` with `{"to":"you@example.com"}`.

## Admin API (port 3002, localhost only)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Service and database status |
| `GET` | `/subscribers` | List subscribers |
| `POST` | `/subscribers` | Add or update by email: `{ email, name?, emailNotificationsEnabled?, locations? }` |
| `PATCH` | `/subscribers/:id` | Change `name`, `emailNotificationsEnabled` or `locations` |
| `DELETE` | `/subscribers/:id` | Remove a subscriber |
| `GET` | `/notifications?status=&limit=` | Delivery history with every attempt |
| `POST` | `/notifications/test` | Send a test email: `{ to }` |

If `EMAIL_ADMIN_TOKEN` is set, every route except `/health` needs `Authorization: Bearer <token>`.

## Run without Docker

Kafka and Postgres must be running (for example via the main `docker compose up`). Then:

```bash
cd services/email-notification
npm install
cp .env.example .env      # then set SMTP_HOST=localhost, or EMAIL_PROVIDER=console
npm start                 # reads ../../.env (database) and ./.env (email settings)
```

## Tests

```bash
npm --prefix services/email-notification install
npm --prefix services/email-notification test
```

The tests cover retries and backoff, temporary vs permanent errors for SMTP and the HTTP providers, templates and HTML escaping, severity, recipient filtering, duplicate prevention, opt-out and configuration checks.

## Notes

- The project has no user accounts yet (the login page is a placeholder), so subscribers are stored in this service's own `notification_subscribers` table and managed through the admin API. When real accounts exist, `findRecipients` in `src/db/repository.mjs` is the one place to point at the users table.
- A new deployment only emails hazards detected after it first starts (`EMAIL_CONSUME_FROM_BEGINNING=false`), so it never mails out old detections.
- Emails are informational; Weather Sentry is not an official warning service.
