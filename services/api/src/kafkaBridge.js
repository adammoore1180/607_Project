import { randomUUID } from 'node:crypto';
import { Kafka, logLevel } from 'kafkajs';
import { topics } from '../../../shared/weather.mjs';

export function createKafkaBridge(store) {
  const kafka = new Kafka({ clientId: 'weather-sentry-dashboard',
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','), logLevel: logLevel.WARN });
  const producer = kafka.producer();
  // Each API session observes new events, independently of the detector's consumer group.
  const consumer = kafka.consumer({ groupId: `dashboard-${randomUUID()}` });
  let ready = false;
  let error = 'Connecting to Kafka';
  let closing = false;
  let retryTimer;
  consumer.on(consumer.events.CRASH, ({ payload }) => {
    ready = false;
    error = payload.error.message;
    if (!payload.restart && !closing) retryTimer = setTimeout(start, 5000);
  });
  consumer.on(consumer.events.GROUP_JOIN, () => { ready = true; error = null; });
  consumer.on(consumer.events.DISCONNECT, () => { ready = false; });
  async function start() {
    if (closing) return;
    const admin = kafka.admin();
    try {
      await admin.connect();
      await admin.createTopics({ waitForLeaders: true,
        topics: Object.values(topics).map(topic => ({ topic, numPartitions: 3, replicationFactor: 1 })) });
      await producer.connect();
      await consumer.connect();
      await consumer.subscribe({ topics: Object.values(topics), fromBeginning: false });
      await consumer.run({ eachMessage: async ({ topic, message }) => {
        try { store.accept(topic, JSON.parse(message.value.toString())); }
        catch (err) { console.error('Ignored invalid dashboard event:', err.message); }
      } });
      console.log('Dashboard Kafka consumer ready');
    } catch (err) {
      ready = false;
      error = err.message;
      console.error('Dashboard Kafka connection:', error);
      await Promise.allSettled([consumer.disconnect(), producer.disconnect()]);
      if (!closing) retryTimer = setTimeout(start, 5000);
    } finally { await admin.disconnect().catch(() => {}); }
  }
  return {
    start,
    status: () => ({ connected: ready, error }),
    async publish(event) {
      if (!ready) throw new Error('Kafka is not connected yet');
      await producer.send({ topic: topics.weather,
        messages: [{ key: event.data.location, value: JSON.stringify(event) }] });
    },
    async close() {
      closing = true;
      ready = false;
      clearTimeout(retryTimer);
      await Promise.allSettled([consumer.disconnect(), producer.disconnect()]);
    },
  };
}
