// Real Kafka transport test using a one-off topic and a one-off consumer group.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const requireApi = createRequire(new URL('../../services/api/package.json', import.meta.url));
const { Kafka, logLevel } = requireApi('kafkajs');

const brokers = (process.env.KAFKA_BROKERS ?? '127.0.0.1:9092').split(',');
const suffix = randomUUID().replaceAll('-', '');
const topic = `ws-it-${suffix}`;
const kafka = new Kafka({ clientId: `weather-sentry-tests-${suffix}`, brokers,
  logLevel: logLevel.NOTHING, requestTimeout: 10000, connectionTimeout: 5000 });

test('Kafka: creates an isolated topic and round-trips a typed weather event', { timeout: 45000 }, async () => {
  assert.equal(process.env.WS_INTEGRATION, '1');
  assert.equal(process.env.WS_ALLOW_INTEGRATION_WRITES, 'yes');
  const admin = kafka.admin();
  const producer = kafka.producer();
  const consumer = kafka.consumer({ groupId: `ws-it-group-${suffix}` });
  let topicCreated = false;
  try {
    await admin.connect();
    await admin.createTopics({ waitForLeaders: true, topics: [{ topic, numPartitions: 1, replicationFactor: 1 }] });
    topicCreated = true;
    await producer.connect();
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: true });
    const id = randomUUID();
    const value = { eventType: 'WeatherDataReceived', eventId: id,
      data: { location: 'Integration-Test', temperatureC: 42, windSpeedKmh: 5 } };
    let timer;
    const received = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`No Kafka message received on ${topic}`)), 18000);
      consumer.run({ eachMessage: async ({ topic: incomingTopic, message }) => {
        if (incomingTopic === topic && message.key?.toString() === id) resolve(JSON.parse(message.value.toString()));
      }}).catch(reject);
    });
    try {
      await producer.send({ topic, messages: [{ key: id, value: JSON.stringify(value) }] });
      assert.deepEqual(await received, value);
    } finally { clearTimeout(timer); }
  } finally {
    await consumer.disconnect().catch(() => {});
    await producer.disconnect().catch(() => {});
    if (topicCreated) await admin.deleteTopics({ topics: [topic] }).catch(error => {
      console.warn(`Cleanup warning: delete ${topic} manually: ${error.message}`);
    });
    await admin.disconnect().catch(() => {});
  }
});
