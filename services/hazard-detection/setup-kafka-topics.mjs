import { Kafka } from 'kafkajs';
import { topics } from '../../shared/weather.mjs';
const admin = new Kafka({ clientId: 'weather-sentry-setup', brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(',') }).admin();
try {
  await admin.connect();
  await admin.createTopics({ waitForLeaders: true, topics: Object.values(topics).map(topic => ({ topic, numPartitions: 3, replicationFactor: 1 })) });
  console.log(await admin.listTopics());
} finally { await admin.disconnect(); }
