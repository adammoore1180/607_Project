import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../config.mjs';
import { initializeSchema, notificationSchemaSql } from '../schema.mjs';

test('loadConfig uses safe defaults when optional environment vars are absent', () => {
  const config = loadConfig({});
  assert.deepEqual(config.kafka.brokers, ['localhost:9092']);
  assert.equal(config.kafka.topic, 'hazards.detected');
  assert.equal(config.smtp.port, 587);
  assert.equal(config.smtp.from, '');
});
test('loadConfig honors Kafka, PostgreSQL and SMTP overrides', () => {
  const config = loadConfig({ KAFKA_BROKERS: 'kafka1:9092,kafka2:9092', POSTGRES_PORT: '5433', SMTP_USER: 'mailer@example.test', SMTP_PORT: '465' });
  assert.deepEqual(config.kafka.brokers, ['kafka1:9092', 'kafka2:9092']);
  assert.equal(config.postgres.port, 5433);
  assert.equal(config.smtp.port, 465);
  assert.ok(config.smtp.from.includes('mailer@example.test'));
});
test('notification schema creates idempotent event-recipient delivery records', async () => {
  let executed;
  await initializeSchema({ query: async sql => { executed = sql; } });
  assert.equal(executed, notificationSchemaSql);
  assert.match(executed, /PRIMARY KEY \(event_id, recipient_email\)/);
});
