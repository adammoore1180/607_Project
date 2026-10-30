import test from 'node:test';
import assert from 'node:assert/strict';
import { belongsToCity, formatReading, latestDetectedObservation } from './dashboardData.js';

test('city filter is case-insensitive and handles missing values', () => {
  assert.equal(belongsToCity('Calgary, Alberta', 'calgary'), true);
  assert.equal(belongsToCity('Edmonton', 'Calgary'), false);
  assert.equal(belongsToCity(null, 'Calgary'), false);
});

test('only numeric known measurements are displayed', () => {
  assert.equal(formatReading(38.346, '°C'), '38.3°C');
  assert.equal(formatReading(null, '°C'), '—');
  assert.equal(formatReading('0', '°C'), '—');
});

test('merges multiple hazards originating from the same weather observation', () => {
  const events = [
    { sourceEventId: 'one', hazardType: 'Extreme heat', observedAt: '2026-10-27T12:00:00Z', temperatureC: 38, windSpeedKmh: null },
    { sourceEventId: 'one', hazardType: 'High wind', observedAt: '2026-10-27T12:00:00Z', temperatureC: null, windSpeedKmh: 80 },
    { sourceEventId: 'older', hazardType: 'High wind', observedAt: '2026-10-26T12:00:00Z', temperatureC: null, windSpeedKmh: 65 }
  ];
  assert.deepEqual(latestDetectedObservation(events), { observedAt: '2026-10-27T12:00:00Z', temperatureC: 38, windSpeedKmh: 80 });
});

test('returns null when no measured hazard data exist', () => {
  assert.equal(latestDetectedObservation([]), null);
  assert.equal(latestDetectedObservation([{ observedAt: 'bad date' }]), null);
});
