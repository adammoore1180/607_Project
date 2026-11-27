// HTTP contract tests run the Express app in-process. They deliberately never
// connect to Kafka, PostgreSQL, Google, Open-Meteo or OpenRouteService.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';

let server;
let baseUrl;
before(async () => {
  server = await new Promise(resolve => { const instance = app.listen(0, '127.0.0.1', () => resolve(instance)); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve())); });
async function api(path, method = 'GET', body) {
  const response = await fetch(`${baseUrl}${path}`, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  return { status: response.status, json: await response.json() };
}
const valid = { location: 'Calgary', temperatureC: 20, windSpeedKmh: 10 };

test('GET /api/health returns service status', async () => {
  const result = await api('/api/health');
  assert.equal(result.status, 200);
  assert.equal(result.json.status, 'ok');
  assert.ok(Number.isFinite(Date.parse(result.json.timestamp)));
});
test('GET /api/monitored-cities returns sorted configured cities', async () => {
  const result = await api('/api/monitored-cities');
  assert.equal(result.status, 200);
  assert.deepEqual(result.json, ['Airdrie', 'Calgary', 'Edmonton', 'Lethbridge']);
});
test('POST /api/weather/demo rejects missing or blank location', async () => {
  for (const location of [undefined, null, '', '   ', 'x'.repeat(121)]) {
    const result = await api('/api/weather/demo', 'POST', { ...valid, location });
    assert.equal(result.status, 400);
  }
});
test('POST /api/weather/demo rejects malformed temperature and wind speed', async () => {
  for (const body of [{ ...valid, temperatureC: 'hot' }, { ...valid, temperatureC: null }, { ...valid, windSpeedKmh: -1 }, { ...valid, windSpeedKmh: '70' }, { ...valid, windSpeedKmh: null }]) {
    const result = await api('/api/weather/demo', 'POST', body);
    assert.equal(result.status, 400);
  }
});
test('POST /api/weather/demo rejects humidity outside 0–100', async () => {
  for (const humidityPercent of [-0.01, 100.01, '50']) {
    const result = await api('/api/weather/demo', 'POST', { ...valid, humidityPercent });
    assert.equal(result.status, 400);
    assert.equal(result.json.error, 'Invalid field humidityPercent');
  }
});
test('POST /api/weather/demo rejects invalid snowfall and forecast values', async () => {
  for (const extra of [{ snowNext24hCm: -1 }, { rainLast24hMm: -3 }, { visibilityM: -1 }, { blizzardHoursNext24h: 1.5 }, { weatherCode: 95.2 }]) {
    const result = await api('/api/weather/demo', 'POST', { ...valid, ...extra });
    assert.equal(result.status, 400);
  }
});
test('POST /api/weather/demo requires boolean hailCodeSupported', async () => {
  const result = await api('/api/weather/demo', 'POST', { ...valid, hailCodeSupported: 'true' });
  assert.equal(result.status, 400);
  assert.match(result.json.error, /must be boolean/);
});
test('POST /api/weather/live returns 400 for an unsupported city without provider access', async () => {
  const result = await api('/api/weather/live', 'POST', { city: 'Toronto' });
  assert.equal(result.status, 400);
});
test('GET /api/shelters rejects unsupported cities', async () => {
  const result = await api('/api/shelters?city=Vancouver');
  assert.equal(result.status, 400);
});
test('unrecognized API endpoint returns JSON 404', async () => {
  const result = await api('/api/does-not-exist');
  assert.equal(result.status, 404);
  assert.equal(result.json.error, 'Route not found');
});
