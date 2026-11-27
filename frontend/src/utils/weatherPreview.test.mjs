import test from 'node:test';
import assert from 'node:assert/strict';
import { saveSimulatedWeather, readSimulatedWeather, clearSimulatedWeather } from './weatherPreview.js';

const saved = new Map();
globalThis.sessionStorage = {
  setItem: (key, value) => saved.set(key, value),
  getItem: key => saved.get(key) ?? null,
  removeItem: key => saved.delete(key)
};
const example = { location: 'Calgary', temperatureC: 38, windSpeedKmh: 75, observedAt: '2026-11-26T12:00:00Z' };

test('saves and retrieves simulated weather in session storage', () => {
  saveSimulatedWeather(example);
  assert.deepEqual(readSimulatedWeather(), example);
});
test('clearing a simulation removes it from the preview', () => {
  saveSimulatedWeather(example);
  clearSimulatedWeather();
  assert.equal(readSimulatedWeather(), null);
});
test('rejects invalid or corrupted stored simulations', () => {
  for (const item of [null, { ...example, location: '' }, { ...example, windSpeedKmh: null }, { ...example, temperatureC: '38' }, { ...example, observedAt: 'not-date' }]) {
    saved.set('weather-sentry:pending-simulation', item === null ? '{' : JSON.stringify(item));
    assert.equal(readSimulatedWeather(), null);
  }
});
test('storage-denied browsers do not break simulated weather actions', () => {
  const storage = globalThis.sessionStorage;
  globalThis.sessionStorage = { setItem() { throw new Error('denied'); }, getItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  try {
    assert.doesNotThrow(() => saveSimulatedWeather(example));
    assert.equal(readSimulatedWeather(), null);
    assert.doesNotThrow(clearSimulatedWeather);
  } finally { globalThis.sessionStorage = storage; }
});
