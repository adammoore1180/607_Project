import test from 'node:test';
import assert from 'node:assert/strict';
import { recordWeatherState, flushHazardOutbox } from './hazardState.mjs';

const weatherEvent = (overrides = {}) => ({ eventType: 'WeatherDataReceived', eventId: 'test-event', data: { location: ' Calgary ', source: 'live', temperatureC: 20, windSpeedKmh: 80, observedAt: '2026-11-26T12:00:00Z', ...overrides } });
function fakePool({ cursor = [], previous = [], failOn } = {}) {
  const calls = [];
  let released = false;
  const client = { query: async (sql, args) => {
    calls.push({ sql: sql.trim(), args });
    if (failOn && sql.includes(failOn)) throw new Error('database failed');
    if (sql.includes('SELECT observed_at, risk_signature')) return { rows: cursor };
    if (sql.includes('SELECT hazard_type, status, severity')) return { rows: previous };
    return { rows: [] };
  }, release() { released = true; } };
  return { connect: async () => client, calls, get released() { return released; } };
}
test('recordWeatherState writes new hazard, outbox message and cursor in one transaction', async () => {
  const pool = fakePool();
  const result = await recordWeatherState(pool, weatherEvent());
  assert.deepEqual(result, { skipped: false, published: 1 });
  assert.ok(pool.calls.some(c => c.sql.includes('INSERT INTO hazard_outbox')));
  assert.ok(pool.calls.some(c => c.sql.includes('INSERT INTO weather_cursors')));
  assert.ok(pool.calls.some(c => c.sql === 'COMMIT'));
  assert.equal(pool.released, true);
  const advisory = pool.calls.find(c => c.sql.includes('pg_advisory_xact_lock'));
  assert.equal(advisory.args[0], 'live|calgary');
});
test('recordWeatherState skips older observations and releases transaction', async () => {
  const pool = fakePool({ cursor: [{ observed_at: '2026-11-27T12:00:00Z', risk_signature: 'x' }] });
  assert.deepEqual(await recordWeatherState(pool, weatherEvent()), { skipped: true, published: 0 });
  assert.equal(pool.calls.some(c => c.sql.includes('INSERT INTO hazard_outbox')), false);
  assert.equal(pool.released, true);
});
test('recordWeatherState emits no message for clear weather without prior hazard', async () => {
  const pool = fakePool();
  const result = await recordWeatherState(pool, weatherEvent({ windSpeedKmh: 10 }));
  assert.equal(result.published, 0);
  assert.ok(pool.calls.some(c => c.sql.includes('INSERT INTO weather_cursors')));
});
test('recordWeatherState rolls back and releases client after database failure', async () => {
  const pool = fakePool({ failOn: 'INSERT INTO weather_cursors' });
  await assert.rejects(recordWeatherState(pool, weatherEvent()), /database failed/);
  assert.ok(pool.calls.some(c => c.sql === 'ROLLBACK'));
  assert.equal(pool.released, true);
});
test('flushHazardOutbox publishes and marks successfully sent messages', async () => {
  const calls = [];
  const payload = { data: { source: 'live', location: 'Calgary' } };
  const pool = { query: async (sql, args) => { calls.push([sql, args]); return sql.includes('SELECT') ? { rows: [{ event_id: 'e1', payload }] } : { rows: [] }; } };
  const sent = [];
  const producer = { send: async args => sent.push(args) };
  assert.equal(await flushHazardOutbox(pool, producer), 1);
  assert.equal(sent[0].topic, 'hazards.detected');
  assert.equal(sent[0].messages[0].key, 'live|calgary');
  assert.deepEqual(calls[1][1], ['e1']);
});
test('flushHazardOutbox does not mark an unsent message as published', async () => {
  const calls = [];
  const pool = { query: async sql => { calls.push(sql); return { rows: [{ event_id: 'e1', payload: { data: { location: 'Calgary', source: 'live' } } }] }; } };
  await assert.rejects(flushHazardOutbox(pool, { send: async () => { throw new Error('Kafka offline'); } }), /Kafka offline/);
  assert.equal(calls.length, 1);
});
