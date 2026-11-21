import { Kafka } from 'kafkajs';
import pg from 'pg';
import { createNotificationTablesSql } from '../../shared/notificationSchema.mjs';
import { shouldEmailHazard, emailSkipReason } from './emailAlert.mjs';
import { emailConfigured, sendHazardEmail } from './emailSender.mjs';

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
});
const kafka = new Kafka({
  clientId: 'weather-sentry-email-notifications',
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
});
const consumer = kafka.consumer({ groupId: 'weather-sentry-email-notifications-v1' });
const allowSimulated = process.env.ENABLE_DEMO_EMAIL_ALERTS === 'true';
let stopping = false;
let flushing = false;
let timer;

// Queue a separate email for every account that opted in to this city.
// A user need not have the browser open: the email comes from the saved
// verified Google address, and subscriptions are stored in PostgreSQL.
export async function enqueueHazardEmails(db, event, options = {}) {
  const allowed = shouldEmailHazard(event, options.allowSimulated ?? false, options.now ?? Date.now());
  if (!allowed) return 0;
  const result = await db.query(`
    INSERT INTO hazard_email_deliveries
      (event_id, user_id, recipient_email, payload)
    SELECT $1, u.id, u.email, $2::jsonb
    FROM hazard_email_subscriptions AS s
    JOIN users AS u ON u.id = s.user_id
    WHERE s.enabled = TRUE
      AND lower(s.city) = lower($3)
      AND s.updated_at <= $4::timestamptz
    ON CONFLICT (event_id, user_id) DO NOTHING
  `, [event.eventId, JSON.stringify(event), event.data.location, event.raisedAt]);
  return result.rowCount;
}

// A durable queue makes a temporary provider outage independent of the
// Kafka consumer. SKIP LOCKED prevents concurrent workers sending the same
// job. We do not mark sent until Resend returns an acceptance ID.
export async function flushPendingEmails(db, send = sendHazardEmail) {
  if (!emailConfigured()) return 0;
  let delivered = 0;

  for (let i = 0; i < 20; i++) {
    const client = await db.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`
        SELECT d.*, s.enabled AS subscribed, s.city AS subscribed_city,
               s.updated_at AS subscription_updated_at,
               u.email AS current_email
        FROM hazard_email_deliveries d
        JOIN users u ON u.id = d.user_id
        LEFT JOIN hazard_email_subscriptions s ON s.user_id = d.user_id
        WHERE d.status = 'pending' AND d.next_attempt_at <= NOW()
        ORDER BY d.created_at, d.event_id
        LIMIT 1 FOR UPDATE OF d SKIP LOCKED
      `);
      const job = result.rows[0];
      if (!job) { await client.query('COMMIT'); break; }

      // A user who opts out (or changes city) before delivery isn't emailed.
      if (!job.subscribed ||
          job.subscribed_city?.toLowerCase() !== job.payload.data.location.toLowerCase() ||
          Date.parse(job.subscription_updated_at) > Date.parse(job.payload.raisedAt)) {
        await client.query(`
          UPDATE hazard_email_deliveries SET status = 'failed',
            last_error = 'Subscription disabled or changed'
          WHERE event_id = $1 AND user_id = $2
        `, [job.event_id, job.user_id]);
        await client.query('COMMIT');
        continue;
      }

      try {
        const providerId = await send({
          event: job.payload, email: job.current_email, userId: job.user_id,
        });
        await client.query(`
          UPDATE hazard_email_deliveries
          SET status = 'sent', attempts = attempts + 1,
              provider_id = $3, sent_at = NOW(), last_error = NULL
          WHERE event_id = $1 AND user_id = $2
        `, [job.event_id, job.user_id, providerId]);
        delivered++;
      } catch (error) {
        const attempts = job.attempts + 1;
        // Permanent 4xx errors (except 429) need operator intervention.
        const isPermanent = error.status >= 400 && error.status < 500 && error.status !== 429;
        const status = isPermanent || attempts >= 5 ? 'failed' : 'pending';
        const retrySeconds = Math.min(900, 30 * 2 ** (attempts - 1));
        await client.query(`
          UPDATE hazard_email_deliveries
          SET status = $3, attempts = $4,
              last_error = $5,
              next_attempt_at = NOW() + ($6::int * INTERVAL '1 second')
          WHERE event_id = $1 AND user_id = $2
        `, [job.event_id, job.user_id, status, attempts, error.message.slice(0, 200), retrySeconds]);
        console.error('Hazard notification delivery failed:', error.message);
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  return delivered;
}

async function flush() {
  if (flushing || stopping) return;
  flushing = true;
  try { await flushPendingEmails(pool); }
  finally { flushing = false; }
}

async function shutdown() {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  await consumer.disconnect().catch(console.error);
  await pool.end();
}
process.once('SIGINT', () => { shutdown().catch(console.error); });
process.once('SIGTERM', () => { shutdown().catch(console.error); });

async function start() {
  await pool.query(createNotificationTablesSql);
  await consumer.connect();
  await consumer.subscribe({ topic: 'hazards.detected', fromBeginning: true });
  if (!emailConfigured()) {
    console.warn('Hazard emails disabled: configure RESEND_API_KEY and EMAIL_FROM. Events still queue for later sending.');
  }
  timer = setInterval(() => flush().catch(console.error), 5000);
  await flush();
  console.log('Automatic hazard email worker listening on hazards.detected');
  await consumer.run({
    eachMessage: async ({ message }) => {
      const event = JSON.parse(message.value.toString());
      const count = await enqueueHazardEmails(pool, event, { allowSimulated });
      if (count) console.log(`Queued ${count} email alert(s) for ${event.data.location}`);
      else if (event.eventType !== 'HazardCleared') {
              const reason = emailSkipReason(event, allowSimulated);
              console.log(reason
                ? `No email for ${event.data?.hazardType} in ${event.data?.location}: ${reason}`
                : `No email for ${event.data?.hazardType} in ${event.data?.location}: no user has hazard emails enabled for that city (saved before this event)`);
            }
      await flush();
    },
  });
}
start().catch(async error => {
  console.error('Hazard notification service failed:', error);
  await shutdown();
  process.exitCode = 1;
});
