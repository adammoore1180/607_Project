import { Kafka } from 'kafkajs';
import { fetchLiveWeather, topics } from '../../shared/weather.mjs';

const kafka = new Kafka({ clientId: 'weather-data-service',
  brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(',') });
const producer = kafka.producer();
const once = !process.argv.includes('--poll');
const interval = Number(process.env.POLL_INTERVAL_MS || 60000);
if (!Number.isFinite(interval) || interval < 10000) throw new Error('POLL_INTERVAL_MS must be at least 10000');
let stopping = false;
let wake;
let timer;
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  stopping = true;
  clearTimeout(timer);
  wake?.();
});
try {
  await producer.connect();
  do {
    try {
      const event = await fetchLiveWeather();
      if (stopping) break;
      await producer.send({ topic: topics.weather,
        messages: [{ key: event.data.location, value: JSON.stringify(event) }] });
      console.log('Published Open-Meteo observation:', event.data);
    } catch (err) {
      console.error('Weather request failed:', err.message);
      if (once) process.exitCode = 1;
    }
    if (once || stopping) break;
    await new Promise(resolve => { wake = resolve; timer = setTimeout(resolve, interval); });
  } while (!stopping);
} catch (err) { console.error(err); process.exitCode = 1; }
finally { await producer.disconnect(); }
