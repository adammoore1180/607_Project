import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { createEventStore } from '../src/eventStore.js';
import { topics, simulatedWeather, fetchLiveWeather } from '../../../shared/weather.mjs';
import { processWeatherEvent } from '../../hazard-detection/processWeatherEvent.mjs';

test('Every scenario produces the expected detector results and correlated read model', () => {
  for (const [name, count] of Object.entries({ heat: 1, cold: 1, wind: 1, combined: 2, normal: 0 })) {
    const store = createEventStore();
    const weather = simulatedWeather(name);
    store.accept(topics.weather, weather);
    assert.equal(store.snapshot().latest.processed, false);
    const hazards = processWeatherEvent(weather);
    assert.equal(hazards.length, count);
    for (const hazard of hazards) {
      store.accept(topics.hazards, hazard);
      store.accept(topics.hazards, hazard); // broker redelivery must not duplicate UI entries
      assert.equal(hazard.source, 'simulation');
      assert.equal(hazard.sourceEventId, weather.eventId);
    }
    store.accept(topics.processed, { eventId: `done-${name}`, eventType: 'WeatherProcessingCompleted',
      sourceEventId: weather.eventId, data: { hazardCount: count } });
    assert.equal(store.snapshot().latest.hazards.length, count);
    assert.equal(store.snapshot().latest.processed, true);
    assert.equal(store.snapshot().totalHazards, count);
  }
});

test('Out-of-order topics correlate, new normal observation clears latest hazards', () => {
  const store = createEventStore();
  const weather = simulatedWeather('heat');
  store.accept(topics.hazards, processWeatherEvent(weather)[0]);
  store.accept(topics.weather, weather);
  assert.equal(store.snapshot().latest.hazards.length, 1);
  store.accept(topics.weather, simulatedWeather('normal'));
  assert.equal(store.snapshot().latest.hazards.length, 0);
  assert.equal(store.snapshot().totalHazards, 1);
});

test('Read model keeps a bounded event history', () => {
  const store = createEventStore();
  for (let i = 0; i < 150; i++) store.accept(topics.weather, simulatedWeather('normal'));
  assert.equal(store.snapshot().events.length, 120);
  assert.ok(store.snapshot().latest.event);
});

test('Open-Meteo conversion preserves UTC time and source; bad responses fail clearly', async () => {
  const event = await fetchLiveWeather(async () => ({ ok: true, json: async () => ({
    current: { temperature_2m: 8, wind_speed_10m: 12, time: 1793145600 },
  }) }));
  assert.equal(event.source, 'open-meteo');
  assert.equal(event.data.observedAt, new Date(1793145600 * 1000).toISOString());
  await assert.rejects(fetchLiveWeather(async () => ({ ok: false, status: 503 })), /HTTP 503/);
  await assert.rejects(fetchLiveWeather(async () => ({ ok: true, json: async () => ({ current: null }) })), /invalid measurements/);
});

test('API publishes rather than bypassing Kafka, reports outages, validates input and exposes results', async t => {
  const store = createEventStore();
  const published = [];
  let connected = true;
  let failLive = false;
  const bridge = { status: () => ({ connected }), publish: async event => { published.push(event); } };
  const app = createApp({ store, bridge, fetchWeather: async () => {
    if (failLive) throw new Error('network unavailable');
    return { ...simulatedWeather('normal'), source: 'open-meteo' };
  } });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body = {}) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await post('/api/demo/scenarios', { scenario: 'combined' })).status, 202);
  assert.equal(published.length, 1);
  assert.equal(store.snapshot().latest, null); // only the consumer may populate read model
  const weather = published[0];
  store.accept(topics.weather, weather);
  for (const hazard of processWeatherEvent(weather)) store.accept(topics.hazards, hazard);
  assert.equal((await (await fetch(url + '/api/dashboard')).json()).latest.hazards.length, 2);
  assert.equal((await post('/api/demo/scenarios', { scenario: '__proto__' })).status, 400);
  assert.equal((await post('/api/weather/refresh')).status, 202);
  failLive = true;
  assert.equal((await post('/api/weather/refresh')).status, 502);
  connected = false;
  assert.equal((await post('/api/demo/scenarios', { scenario: 'heat' })).status, 503);
  assert.equal((await post('/api/weather/refresh')).status, 503);
});
