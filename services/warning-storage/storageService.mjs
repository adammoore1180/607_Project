import { Kafka } from 'kafkajs';
import pg from 'pg';

import { createHazardTableSql }
  from '../../shared/hazardSchema.mjs';

const pool = new pg.Pool({
  host: process.env.POSTGRES_HOST || '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT || 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB
});

const kafka = new Kafka({
  clientId: 'weather-sentry-hazard-storage',
  brokers: (
    process.env.KAFKA_BROKERS ||
    'localhost:9092'
  ).split(',')
});

const consumer = kafka.consumer({
  groupId: 'weather-sentry-hazard-storage'
});

async function start() {
  await pool.query(createHazardTableSql);

  console.log(
    'PostgreSQL connected; hazard_events ready.'
  );

  await consumer.connect();

  await consumer.subscribe({
    topic: 'hazards.detected',
    fromBeginning: true
  });

  await consumer.run({
    eachMessage: async ({ message }) => {
      const event = JSON.parse(
        message.value.toString()
      );

      const allowedTypes = [
        'HazardDetected',
        'HazardUpdated',
        'HazardCleared'
      ];

      if (
        !allowedTypes.includes(event.eventType) ||
        !event.eventId ||
        !event.sourceEventId ||
        !event.data?.hazardType ||
        !event.data?.location ||
        !event.data?.observedAt
      ) {
        throw new Error('Invalid hazard event');
      }

      const {
        hazardType,
        location,
        temperatureC,
        windSpeedKmh,
        observedAt,
        status,
        severity,
        reason
      } = event.data;

      await pool.query(`
        INSERT INTO hazard_events (
          event_id,
          source_event_id,
          hazard_type,
          location,
          temperature_c,
          wind_speed_kmh,
          observed_at,
          payload,
          status,
          severity,
          reason
        )
        VALUES (
          $1,$2,$3,$4,$5,$6,
          $7,$8,$9,$10,$11
        )
        ON CONFLICT (event_id) DO NOTHING
      `, [
        event.eventId,
        event.sourceEventId,
        hazardType,
        location,
        temperatureC ?? null,
        windSpeedKmh ?? null,
        observedAt,
        event,
        status || 'active',
        severity ?? null,
        reason ?? null
      ]);

      console.log(
        `Stored ${hazardType}: ${status} in ${location}`
      );
    }
  });
}

let stopping = false;

async function shutdown() {
  if (stopping) return;
  stopping = true;

  try {
    await consumer.disconnect();
  } catch (error) {
    console.error(error);
  }

  try {
    await pool.end();
  } catch (error) {
    console.error(error);
  }
}

process.once('SIGINT', () => {
  shutdown().catch(console.error);
});

process.once('SIGTERM', () => {
  shutdown().catch(console.error);
});

start().catch(async error => {
  console.error('Storage consumer failed:', error);
  await shutdown();
  process.exitCode = 1;
});