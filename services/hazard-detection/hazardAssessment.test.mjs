import test from 'node:test';
import assert from 'node:assert/strict';
import { assessHazards, detectHazards } from './detectHazards.mjs';

const weather = (overrides = {}) => ({ location: 'Calgary', observedAt: '2026-11-26T12:00:00Z', temperatureC: 20, windSpeedKmh: 10, ...overrides });

test('optional hazard fields are unknown when measurements are absent', () => {
  const result = assessHazards(weather());
  for (const name of ['Heavy snowfall forecast', 'Blizzard-like conditions forecast', 'Rainfall-related flood potential', 'Freezing rain indicated', 'Thunderstorm indicated', 'Hail indicated', 'Elevated fire-weather conditions']) {
    assert.equal(result[name].status, 'unknown', name);
  }
});
test('complete benign readings produce clear hazard states', () => {
  const result = assessHazards(weather({ snowNext24hCm: 0, blizzardHoursNext24h: 0, rainNext24hMm: 0, humidityPercent: 70, rainLast24hMm: 4, weatherCode: 0, hailCodeSupported: true }));
  assert.ok(Object.values(result).every(s => s.status === 'clear'));
});
test('snowfall watch and warning thresholds are distinct and inclusive', () => {
  assert.deepEqual(['clear', 'active', 'active'], [14.9, 15, 25].map(snowNext24hCm => assessHazards(weather({ snowNext24hCm }))['Heavy snowfall forecast'].status));
  assert.equal(assessHazards(weather({ snowNext24hCm: 15 }))['Heavy snowfall forecast'].severity, 'watch');
  assert.equal(assessHazards(weather({ snowNext24hCm: 25 }))['Heavy snowfall forecast'].severity, 'warning');
});
test('blizzard-like forecast needs four consecutive qualifying hours', () => {
  assert.equal(assessHazards(weather({ blizzardHoursNext24h: 3 }))['Blizzard-like conditions forecast'].status, 'clear');
  assert.equal(assessHazards(weather({ blizzardHoursNext24h: 4 }))['Blizzard-like conditions forecast'].severity, 'warning');
});
test('elevated fire-weather screening escalates from watch to warning', () => {
  const watch = assessHazards(weather({ temperatureC: 25, windSpeedKmh: 25, humidityPercent: 30, rainLast24hMm: 0 }));
  assert.equal(watch['Elevated fire-weather conditions'].severity, 'watch');
  const warning = assessHazards(weather({ temperatureC: 30, windSpeedKmh: 35, humidityPercent: 20, rainLast24hMm: 0 }));
  assert.equal(warning['Elevated fire-weather conditions'].severity, 'warning');
});
test('fire-weather risk is clear if rainfall is above threshold', () => {
  const result = assessHazards(weather({ temperatureC: 35, windSpeedKmh: 80, humidityPercent: 15, rainLast24hMm: 1 }));
  assert.equal(result['Elevated fire-weather conditions'].status, 'clear');
});
test('rainfall-related flood watch and warning threshold are inclusive', () => {
  assert.equal(assessHazards(weather({ rainNext24hMm: 29.9 }))['Rainfall-related flood potential'].status, 'clear');
  assert.equal(assessHazards(weather({ rainNext24hMm: 30 }))['Rainfall-related flood potential'].severity, 'watch');
  assert.equal(assessHazards(weather({ rainNext24hMm: 60 }))['Rainfall-related flood potential'].severity, 'warning');
});
test('freezing rain and thunderstorm weather codes are separately classified', () => {
  assert.equal(assessHazards(weather({ weatherCode: 66 }))['Freezing rain indicated'].severity, 'watch');
  assert.equal(assessHazards(weather({ weatherCode: 95 }))['Thunderstorm indicated'].severity, 'watch');
  assert.equal(assessHazards(weather({ weatherCode: 95 }))['Freezing rain indicated'].status, 'clear');
});
test('hail classification requires a hail-capable source flag', () => {
  assert.equal(assessHazards(weather({ weatherCode: 99 }))['Hail indicated'].status, 'unknown');
  assert.equal(assessHazards(weather({ weatherCode: 99, hailCodeSupported: true }))['Hail indicated'].severity, 'watch');
  assert.equal(assessHazards(weather({ weatherCode: 95, hailCodeSupported: true }))['Hail indicated'].status, 'clear');
});
test('detectHazards includes severity, reason and core measurements for active alerts', () => {
  const hazards = detectHazards(weather({ rainNext24hMm: 31 }));
  assert.equal(hazards.length, 1);
  assert.equal(hazards[0].severity, 'watch');
  assert.ok(hazards[0].reason.includes('31'));
  assert.equal(hazards[0].windSpeedKmh, 10);
});
test('rejects invalid shapes, nonfinite core measurements and empty timestamp', () => {
  for (const input of [null, [], 'weather', weather({ location: ' ' }), weather({ temperatureC: Infinity }), weather({ windSpeedKmh: NaN }), weather({ observedAt: '' })]) {
    assert.throws(() => assessHazards(input), /Invalid weather observation/);
  }
});
