import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHazardStorageEvent, hazardInsertParams, persistHazardEvent } from '../eventStorage.mjs';
const event = (type = 'HazardDetected') => ({ eventType: type, eventId: 'e1', sourceEventId: 'raw1', data: { hazardType: 'High wind', location: 'Calgary', observedAt: '2026-11-26T12:00:00Z', status: 'active', severity: 'warning', temperatureC: 10, windSpeedKmh: 80 } });
test('accepts detected, updated and cleared hazard messages', () => {
  for (const type of ['HazardDetected', 'HazardUpdated', 'HazardCleared']) assert.equal(parseHazardStorageEvent(event(type)).eventType, type);
});
test('parses JSON event strings received from Kafka', () => {
  assert.deepEqual(parseHazardStorageEvent(JSON.stringify(event())), event());
});
test('rejects malformed JSON and missing required hazard event fields', () => {
  assert.throws(() => parseHazardStorageEvent('{'));
  for (const candidate of [null, {}, { ...event(), eventType: 'WeatherDataReceived' }, { ...event(), sourceEventId: '' }, { ...event(), data: { location: 'Calgary' } }]) {
    assert.throws(() => parseHazardStorageEvent(candidate), /Invalid hazard event/);
  }
});
test('maps full hazard event to ordered SQL insert parameters', () => {
  const params = hazardInsertParams(event());
  assert.equal(params.length, 11);
  assert.deepEqual(params.slice(0, 4), ['e1', 'raw1', 'High wind', 'Calgary']);
  assert.equal(params[7].eventId, 'e1');
  assert.equal(params[8], 'active');
  assert.equal(params[9], 'warning');
});
test('defaults optional measurements and status without changing event payload', () => {
  const item = event('HazardCleared');
  delete item.data.status;
  delete item.data.temperatureC;
  delete item.data.windSpeedKmh;
  const params = hazardInsertParams(item);
  assert.equal(params[4], null);
  assert.equal(params[5], null);
  assert.equal(params[8], 'active');
});

test('persists a Kafka hazard with the same parameterized SQL as the storage worker', async () => {
  const calls = [];
  const db = { query: async (sql, params) => { calls.push({ sql, params }); return { rowCount: 1 }; } };
  const payload = event();
  const saved = await persistHazardEvent(db, JSON.stringify(payload));
  assert.deepEqual(saved, payload);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /ON CONFLICT \(event_id\) DO NOTHING/);
  assert.deepEqual(calls[0].params, hazardInsertParams(payload));
});

test('rejects malformed storage messages before issuing a PostgreSQL INSERT', async () => {
  let queries = 0;
  const db = { query: async () => { queries++; } };
  await assert.rejects(() => persistHazardEvent(db, '{bad-json'));
  await assert.rejects(() => persistHazardEvent(db, { ...event(), eventType: 'WeatherDataReceived' }),
    /Invalid hazard event/);
  assert.equal(queries, 0);
});
