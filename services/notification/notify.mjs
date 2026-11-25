import { findRecipientsForLocation } from './subscribers.mjs';
import { buildAlertEmail, sendEmail } from './email.mjs';

// Only new or changed active hazards are emailed;
export function shouldNotify(event) {
  return (
    ['HazardDetected', 'HazardUpdated'].includes(event?.eventType) &&
    typeof event.eventId === 'string' &&
    event.data?.status === 'active' &&
    typeof event.data?.hazardType === 'string' &&
    typeof event.data?.location === 'string'
  );
}

async function alreadySent(db, eventId, email) {
  const { rows } = await db.query(`
    SELECT 1 FROM notification_log
    WHERE event_id = $1 AND recipient_email = $2 AND status = 'sent'
  `, [eventId, email]);

  return rows.length > 0;
}

async function recordDelivery(db, eventId, email, status, error = null) {
  await db.query(`
    INSERT INTO notification_log (event_id, recipient_email, status, error)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (event_id, recipient_email) DO UPDATE SET
      status = EXCLUDED.status,
      error = EXCLUDED.error,
      updated_at = NOW()
  `, [eventId, email, status, error]);
}

// Emails every matching recipient (subscribers and signed-up users) once. A failed
// email is logged, not thrown, so one bad address does not block the others or stop
// the consumer.
export async function handleHazardEvent(
  event,
  { db, mailer, from, sendOptions, log = console }
) {
  const result = { sent: 0, failed: 0, skipped: 0 };

  if (!shouldNotify(event)) return result;

  const recipients = await findRecipientsForLocation(db, event.data.location);

  for (const recipient of recipients) {
    if (await alreadySent(db, event.eventId, recipient.email)) {
      result.skipped++;
      continue;
    }

    try {
      await sendEmail(
        mailer,
        buildAlertEmail(event, recipient, from),
        sendOptions
      );

      await recordDelivery(db, event.eventId, recipient.email, 'sent');
      result.sent++;
    } catch (error) {
      await recordDelivery(db, event.eventId, recipient.email, 'failed', error.message);
      result.failed++;

      log.error(
        `Email to ${recipient.email} failed: ${error.message}`
      );
    }
  }

  return result;
}
