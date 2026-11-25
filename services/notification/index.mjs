import { Kafka } from 'kafkajs';
import pg from 'pg';

import { loadConfig } from './config.mjs';
import { initializeSchema } from './schema.mjs';
import { createMailer, isMailerConfigured } from './email.mjs';
import { handleHazardEvent } from './notify.mjs';

export async function startNotificationService(config = loadConfig()) {
  const pool = new pg.Pool(config.postgres);

  const kafka = new Kafka({
    clientId: config.kafka.clientId,
    brokers: config.kafka.brokers
  });

  const consumer = kafka.consumer({
    groupId: config.kafka.groupId
  });

  const mailer = createMailer(config.smtp);

  let stopping = false;

  async function stop() {
    if (stopping) return;
    stopping = true;

    try { await consumer.disconnect(); } catch (error) { console.error(error); }
    try { await pool.end(); } catch (error) { console.error(error); }
    mailer.close();
  }

  try {
    await initializeSchema(pool);
    console.log('PostgreSQL connected; notification tables ready.');

    // A missing or wrong login is reported here; each email that fails is still logged.
    if (!isMailerConfigured(config.smtp)) {
      console.warn('SMTP_USER and SMTP_PASS are not set in .env; alert emails will fail.');
    } else {
      await mailer.verify()
        .then(() => console.log(`Email sending ready as ${config.smtp.user}.`))
        .catch(error => console.warn(`Email login failed: ${error.message}`));
    }

    await consumer.connect();

    // Only hazards from now on: a new subscriber is not emailed old history.
    await consumer.subscribe({
      topic: config.kafka.topic,
      fromBeginning: false
    });

    await consumer.run({
      eachMessage: async ({ message }) => {
        let event;

        try {
          event = JSON.parse(message.value.toString());
        } catch {
          console.error('Skipping message that is not valid JSON.');
          return;
        }

        const result = await handleHazardEvent(event, {
          db: pool,
          mailer,
          from: config.smtp.from
        });

        if (result.sent || result.failed) {
          console.log(
            `${event.data.hazardType} in ${event.data.location}: ` +
            `${result.sent} sent, ${result.failed} failed`
          );
        }
      }
    });

    console.log(`Notification service listening on ${config.kafka.topic}.`);
  } catch (error) {
    await stop();
    throw error;
  }

  return stop;
}

const stopService = await startNotificationService().catch(error => {
  console.error('Notification service failed:', error);
  process.exitCode = 1;
});

if (stopService) {
  process.once('SIGINT', () => stopService().catch(console.error));
  process.once('SIGTERM', () => stopService().catch(console.error));
}
