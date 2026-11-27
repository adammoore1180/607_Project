import test from 'node:test';
import assert from 'node:assert/strict';
import { mapOpenMeteoWeather, getCurrentWeather, coordinates } from '../src/liveWeather.js';

const observation = (overrides = {}) => ({ current: { time: '2026-11-26T12:00', temperature_2m: -4, wind_speed_10m: 20, weather_code: 95, ...overrides } });
function hourlyData() {
  const time = [];
  for (let i = -23; i <= 24; i++) time.push(new Date(Date.parse('2026-11-26T12:00Z') + i * 3600000).toISOString().slice(0, 16));
  const size = time.length;
  return { time, rain: Array(size).fill(1.5), snowfall: Array(size).fill(0.5), wind_speed_10m: Array(size).fill(10), visibility: Array(size).fill(1500), snow_depth: Array(size).fill(0) };
}
test('maps supported current weather fields to Weather Sentry fields', () => {
  const result = mapOpenMeteoWeather('Calgary', observation({ relative_humidity_2m: 45 }));
  assert.equal(result.location, 'Calgary');
  assert.equal(result.observedAt, '2026-11-26T12:00Z');
  assert.equal(result.temperatureC, -4);
  assert.equal(result.humidityPercent, 45);
  assert.equal(result.weatherCode, 95);
  assert.equal(result.hailCodeSupported, false);
  assert.equal(result.rainNext24hMm, null);
});
test('rejects missing, nonnumeric, and invalid-time current observations', () => {
  for (const data of [undefined, {}, observation({ temperature_2m: null }), observation({ wind_speed_10m: NaN }), observation({ time: 'invalid' })]) {
    assert.throws(() => mapOpenMeteoWeather('Calgary', data), /Invalid current weather data/);
  }
});
test('aggregates a complete 24-hour past/forecast and calculates blizzard run', () => {
  const hourly = hourlyData();
  // 4 contiguous forecast hours of wind, low visibility and snowfall
  for (let i = 24; i <= 27; i++) { hourly.wind_speed_10m[i] = 45; hourly.visibility[i] = 200; }
  const weather = mapOpenMeteoWeather('Calgary', { ...observation(), hourly });
  assert.equal(weather.rainLast24hMm, 36);
  assert.equal(weather.rainNext24hMm, 36);
  assert.equal(weather.snowNext24hCm, 12);
  assert.equal(weather.blizzardHoursNext24h, 4);
});
test('does not claim a full forecast if data are missing', () => {
  const hourly = hourlyData();
  hourly.rain[30] = null;
  hourly.visibility[25] = null;
  const weather = mapOpenMeteoWeather('Calgary', { ...observation(), hourly });
  assert.equal(weather.rainNext24hMm, null);
  assert.equal(weather.snowNext24hCm, null);
  assert.equal(weather.blizzardHoursNext24h, null);
});
test('returns zero blizzard hours when complete forecast does not meet conditions', () => {
  const result = mapOpenMeteoWeather('Calgary', { ...observation(), hourly: hourlyData() });
  assert.equal(result.blizzardHoursNext24h, 0);
});
test('getCurrentWeather rejects unsupported cities before any network call', async () => {
  await assert.rejects(getCurrentWeather('Vancouver'), error => error.status === 400);
  assert.ok(coordinates.Calgary);
});
test('getCurrentWeather sends selected coordinates and maps stubbed Open-Meteo response', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let called;
  globalThis.fetch = async url => { called = String(url); return { ok: true, json: async () => observation() }; };
  const result = await getCurrentWeather('Edmonton');
  assert.equal(result.location, 'Edmonton');
  assert.ok(called.includes('latitude=53.5461'));
  assert.ok(called.includes('forecast_hours=25'));
});
test('getCurrentWeather reports upstream HTTP errors', async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async () => ({ ok: false, status: 503 });
  await assert.rejects(getCurrentWeather('Calgary'), /status 503/);
});
