import test from 'node:test';
import assert from 'node:assert/strict';
import { assessHazards, detectHazards } from './detectHazards.mjs';

const weather = (changes = {}) => ({
  location: 'Calgary', observedAt: '2026-11-22T12:00:00Z',
  temperatureC: 20, windSpeedKmh: 10, ...changes
});
const check = (values, type) => assessHazards(weather(values))[type];

// Boundary cases deliberately check both sides of each configured threshold.
test('snowfall below watch / at watch / below warning / at warning', () => {
  const type = 'Heavy snowfall forecast';
  for (const [cm, status, severity] of [
    [14.9, 'clear', null], [15, 'active', 'watch'],
    [24.9, 'active', 'watch'], [25, 'active', 'warning']
  ]) {
    assert.deepEqual(
      [check({ snowNext24hCm: cm }, type).status, check({ snowNext24hCm: cm }, type).severity],
      [status, severity]
    );
  }
});

test('flood rainfall below watch / at watch / below warning / at warning', () => {
  const type = 'Rainfall-related flood potential';
  for (const [mm, status, severity] of [
    [29.9, 'clear', null], [30, 'active', 'watch'],
    [59.9, 'active', 'watch'], [60, 'active', 'warning']
  ]) {
    const result = check({ rainNext24hMm: mm }, type);
    assert.equal(result.status, status);
    assert.equal(result.severity, severity);
  }
});

test('missing rainfall must be unknown, not clear', () => {
  assert.equal(check({}, 'Rainfall-related flood potential').status, 'unknown');
});

test('missing snowfall must be unknown, not clear', () => {
  assert.equal(check({}, 'Heavy snowfall forecast').status, 'unknown');
});

test('fire-weather watch requires warm, dry, windy and low-rain conditions', () => {
  const result = check({ temperatureC: 25, humidityPercent: 30,
    windSpeedKmh: 25, rainLast24hMm: 0 }, 'Elevated fire-weather conditions');
  assert.equal(result.status, 'active');
  assert.equal(result.severity, 'watch');
});

test('fire-weather reaches warning at stronger thresholds', () => {
  const result = check({ temperatureC: 30, humidityPercent: 20,
    windSpeedKmh: 35, rainLast24hMm: 0 }, 'Elevated fire-weather conditions');
  assert.equal(result.severity, 'warning');
});

test('missing humidity makes fire-weather assessment unknown', () => {
  assert.equal(check({ temperatureC: 35, windSpeedKmh: 40, rainLast24hMm: 0 },
    'Elevated fire-weather conditions').status, 'unknown');
});

test('rainfall at fire-risk exclusion boundary prevents fire warning', () => {
  assert.equal(check({ temperatureC: 35, humidityPercent: 10,
    windSpeedKmh: 40, rainLast24hMm: 1 },
  'Elevated fire-weather conditions').status, 'clear');
});

test('blizzard duration at four hours triggers warning', () => {
  const type = 'Blizzard-like conditions forecast';
  assert.equal(check({ blizzardHoursNext24h: 3 }, type).status, 'clear');
  assert.equal(check({ blizzardHoursNext24h: 4 }, type).severity, 'warning');
});

test('weather codes 66 and 67 indicate freezing rain', () => {
  for (const weatherCode of [66, 67]) {
    assert.equal(check({ weatherCode }, 'Freezing rain indicated').severity, 'watch');
  }
});

test('codes 95, 96 and 99 indicate thunderstorms', () => {
  for (const weatherCode of [95, 96, 99]) {
    assert.equal(check({ weatherCode }, 'Thunderstorm indicated').status, 'active');
  }
});

test('hail stays unknown unless source explicitly supports hail codes', () => {
  const type = 'Hail indicated';
  assert.equal(check({ weatherCode: 99 }, type).status, 'unknown');
  assert.equal(check({ weatherCode: 99, hailCodeSupported: true }, type).severity, 'watch');
});

test('non-hail code is clear when hail coding is supported', () => {
  assert.equal(check({ weatherCode: 95, hailCodeSupported: true },
    'Hail indicated').status, 'clear');
});

test('multiple independent hazards are returned without dropping any', () => {
  const active = detectHazards(weather({ temperatureC: 38, windSpeedKmh: 80,
    snowNext24hCm: 25, rainNext24hMm: 60 }));
  assert.deepEqual(new Set(active.map(h => h.hazardType)), new Set([
    'Extreme heat', 'High wind', 'Heavy snowfall forecast',
    'Rainfall-related flood potential'
  ]));
});

test('omitted optional measurements never create a false hazard', () => {
  assert.deepEqual(detectHazards(weather()), []);
});
