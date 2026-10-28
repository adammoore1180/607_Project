import express from 'express';
import cors from 'cors';
import { fetchLiveWeather, scenarios, simulatedWeather } from '../../../shared/weather.mjs';

export function createApp({ store, bridge, fetchWeather = fetchLiveWeather }) {
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json({ limit: '16kb' }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'weather-sentry-api', kafka: bridge.status() }));
  app.get('/api/dashboard', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ ...store.snapshot(), kafka: bridge.status() });
  });
  app.get('/api/warnings', (req, res) => res.json({
    data: store.snapshot().events.filter(event => event.eventType === 'HazardDetected'), source: 'kafka-session',
  }));
  app.get('/api/shelters', (req, res) => res.json({ data: [], count: 0, source: 'not-implemented' }));
  app.post('/api/demo/scenarios', async (req, res) => {
    if (!Object.hasOwn(scenarios, req.body?.scenario)) return res.status(400).json({ error: 'Choose a valid scenario' });
    if (!bridge.status().connected) return res.status(503).json({ error: 'Kafka is not connected. Check Docker and try again.' });
    const event = simulatedWeather(req.body.scenario);
    await bridge.publish(event);
    res.status(202).json({ eventId: event.eventId, message: 'Simulation published to Kafka' });
  });
  let refreshing = false;
  app.post('/api/weather/refresh', async (req, res) => {
    if (!bridge.status().connected) return res.status(503).json({ error: 'Kafka is not connected. Check Docker and try again.' });
    if (refreshing) return res.status(409).json({ error: 'A live weather request is already in progress' });
    refreshing = true;
    try {
      const event = await fetchWeather();
      await bridge.publish(event);
      res.status(202).json({ eventId: event.eventId, message: 'Live observation published to Kafka' });
    } catch (err) { res.status(502).json({ error: `Live weather unavailable: ${err.message}. You can still use a simulated scenario.` }); }
    finally { refreshing = false; }
  });
  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).json({ error: err.status === 400 ? 'Invalid JSON request' : 'Request failed. Check the API terminal.' });
  });
  return app;
}
