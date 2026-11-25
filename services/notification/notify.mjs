import { findSubscribersForLocation } from './subscribers.mjs';
import { buildAlertEmail, sendEmail } from './email.mjs';

// Only new or changed active hazards are emailed; cleared hazards are not.
export function shouldNotify(event) {
  return (
    ['HazardDetected', 'HazardUpdated'].includes(event?.eventType) &&
    typeof event.eventId === 'string' &&
    event.data?.status === 'active' &&
    typeof event.data?.hazardType === 'string' &&
    typeof event.data?.location === 'string'
  );
}

async function alreadySent(db, eventId, subscriberId) {
  const { rows } = await db.query(`
    SELECT 1 FROM notification_log
    WHERE event_id = $1 AND subscriber_id = $2 AND status = 'sent'
  `, [eventId, subscriberId]);

  return rows.length > 0;
}

async function recordDelivery(db, eventId, subscriberId, status, error = null) {
  await db.query(`
    INSERT INTO notification_log (event_id, subscriber_id, status, error)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (event_id, subscriber_id) DO UPDATE SET
      status = EXCLUDED.status,
      error = EXCLUDED.error,
      updated_at = NOW()
  `, [eventId, subscriberId, status, error]);
}

// Emails every matching subscriber once. A failed email is logged, not thrown,
// so one bad address does not block the others or stop the consumer.
export async function handleHazardEvent(
  event,
  { db, mailer, from, sendOptions, log = console }
) {
  const result = { sent: 0, failed: 0, skipped: 0 };

  if (!shouldNotify(event)) return result;

  const subscribers = await findSubscribersForLocation(db, event.data.location);

  for (const subscriber of subscribers) {
    if (await alreadySent(db, event.eventId, subscriber.id)) {
      result.skipped++;
      continue;
    }

    try {
      await sendEmail(
        mailer,
        buildAlertEmail(event, subscriber, from),
        sendOptions
      );

      await recordDelivery(db, event.eventId, subscriber.id, 'sent');
      result.sent++;
    } catch (error) {
      await recordDelivery(db, event.eventId, subscriber.id, 'failed', error.message);
      result.failed++;

      log.error(
        `Email to ${subscriber.email} failed: ${error.message}`
      );
    }
  }

  return result;
}
