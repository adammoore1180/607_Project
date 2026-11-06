import { Kafka } from 'kafkajs';
import pg from 'pg';

import { createHazardStateSql }
  from '../../shared/hazardSchema.mjs';

import {
  recordWeatherState,
  flushHazardOutbox
} from './hazardState.mjs';

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB
});

const kafka = new Kafka({
  clientId: 'weather-sentry-hazard-detection',
  brokers: (
    process.env.KAFKA_BROKERS ||
    'localhost:9092'
  ).split(',')
});

const consumer = kafka.consumer({
  groupId: 'hazard-detection-group'
});

const producer = kafka.producer();

let stopping = false;
let pollTimer;
let flushing = false;

async function flush() {
  if (flushing || stopping) return;

  flushing = true;

  try {
    await flushHazardOutbox(pool, producer);
  } finally {
    flushing = false;
  }
}

async function shutdown() {
  if (stopping) return;

  stopping = true;
  clearInterval(pollTimer);

  await consumer.disconnect().catch(console.error);
  await producer.disconnect().catch(console.error);
  await pool.end();
}

process.once('SIGINT', () => {
  shutdown().catch(console.error);
});

process.once('SIGTERM', () => {
  shutdown().catch(console.error);
});

async function start() {
  // Create state tables if necessary.
  await pool.query(createHazardStateSql);

  await producer.connect();
  await consumer.connect();

  await consumer.subscribe({
    topic: 'weather.observations.raw',
    fromBeginning: true
  });

  // Retry pending events after a restart.
  await flush();

  // Retry unsent notifications every five seconds.
  pollTimer = setInterval(() => {
    flush().catch(error =>
      console.error('Outbox retry failed:', error)
    );
  }, 5000);

  console.log(
    'Hazard detector running with persistent state'
  );

  await consumer.run({
    eachMessage: async ({ message }) => {
      const event = JSON.parse(
        message.value.toString()
      );

      const result = await recordWeatherState(
        pool,
        event
      );

      console.log(
        `Weather processed: ${result.published} transitions, ` +
        `skipped=${result.skipped}`
      );

      // Failed publishing leaves events in the outbox.
      await flush();
    }
  });
}

start().catch(async error => {
  console.error('Hazard detection failed:', error);
  await shutdown();
  process.exitCode = 1;
});