import test from 'node:test';
import assert from 'node:assert/strict';
import { recordWeatherState, flushHazardOutbox } from './hazardState.mjs';

const observation = (overrides = {}) => ({
  eventType: 'WeatherDataReceived', eventId: 'weather-001',
  data: {
    location: 'Calgary', source: 'live',
    temperatureC: 20, windSpeedKmh: 80,
    observedAt: '2026-11-22T12:00:00Z', ...overrides
  }
});

// Lightweight SQL adapter, not a real PostgreSQL test: simulates the responses
// needed to test transaction flow and the outbox's acknowledgement ordering.
function fakePool({ cursor = [], states = [], failAt = null } = {}) {
  const queries = [];
  const client = {
    async query(sql, params) {
      const statement = String(sql).trim();
      queries.push({ statement, params });
      if (failAt && statement.includes(failAt)) throw Error('simulated database failure');
      if (statement.includes('FROM weather_cursors')) return { rows: cursor };
      if (statement.includes('FROM hazard_states')) return { rows: states };
      return { rows: [] };
    },
    release() { queries.push({ statement: 'RELEASE' }); }
  };
  return { queries, connect: async () => client };
}

test('new high wind persists state and one outbox message atomically', async () => {
  const pool = fakePool();
  const result = await recordWeatherState(pool, observation());
  assert.deepEqual(result, { skipped: false, published: 1 });
  const sql = pool.queries.map(q => q.statement);
  assert.equal(sql[0], 'BEGIN');
  assert.ok(sql.some(s => s.includes('INSERT INTO hazard_states')));
  assert.equal(sql.filter(s => s.includes('INSERT INTO hazard_outbox')).length, 1);
  assert.equal(sql.at(-2), 'COMMIT');
  assert.equal(sql.at(-1), 'RELEASE');
});

test('same timestamp and same risk state is skipped without publishing', async () => {
  const first = fakePool();
  await recordWeatherState(first, observation());
  const cursorWrite = first.queries.find(q => q.statement.includes('INSERT INTO weather_cursors'));
  const [, , observedAt, riskSignature] = cursorWrite.params;
  const second = fakePool({ cursor: [{ observed_at: observedAt, risk_signature: riskSignature }] });
  assert.deepEqual(await recordWeatherState(second, observation()),
    { skipped: true, published: 0 });
  assert.ok(!second.queries.some(q => q.statement.includes('INSERT INTO hazard_outbox')));
});

test('older weather reading is ignored', async () => {
  const pool = fakePool({ cursor: [{ observed_at: '2026-11-22T13:00:00Z', risk_signature: 'old' }] });
  assert.equal((await recordWeatherState(pool, observation())).skipped, true);
});

test('unchanged active hazard does not produce duplicate outbox alerts', async () => {
  const pool = fakePool({ states: [{
    hazard_type: 'High wind', status: 'active', severity: 'warning'
  }] });
  assert.equal((await recordWeatherState(pool, observation())).published, 0);
  assert.ok(!pool.queries.some(q => q.statement.includes('INSERT INTO hazard_outbox')));
});

test('database failure rolls back transaction and releases client', async () => {
  const pool = fakePool({ failAt: 'INSERT INTO weather_cursors' });
  await assert.rejects(recordWeatherState(pool, observation()), /simulated database failure/);
  const sql = pool.queries.map(q => q.statement);
  assert.ok(sql.includes('ROLLBACK'));
  assert.equal(sql.at(-1), 'RELEASE');
  assert.ok(!sql.includes('COMMIT'));
});

test('missing rain data does not clear a previously active flood hazard', async () => {
  const pool = fakePool({ states: [{
    hazard_type: 'Rainfall-related flood potential', status: 'active', severity: 'warning'
  }] });
  const result = await recordWeatherState(pool, observation({ windSpeedKmh: 10 }));
  assert.equal(result.published, 0);
  assert.ok(!pool.queries.some(q => q.statement.includes('INSERT INTO hazard_outbox')));
});

test('outbox marks a message published only after Kafka send succeeds', async () => {
  const calls = [];
  const payload = { eventType: 'HazardDetected',
    data: { source: 'live', location: 'Calgary' } };
  const pool = {
    async query(sql) {
      calls.push(String(sql).trim());
      if (String(sql).includes('SELECT event_id')) return {
        rows: [{ event_id: 'abc', payload }]
      };
      return { rows: [] };
    }
  };
  const producer = { async send(message) {
    calls.push('SEND');
    assert.equal(message.topic, 'hazards.detected');
    assert.equal(message.messages[0].key, 'live|calgary');
  } };
  assert.equal(await flushHazardOutbox(pool, producer), 1);
  assert.deepEqual(calls.map(s => s.includes('UPDATE hazard_outbox') ? 'UPDATE' :
    s.includes('SELECT event_id') ? 'SELECT' : s), ['SELECT', 'SEND', 'UPDATE']);
});

test('outbox preserves pending item if Kafka publish fails', async () => {
  const calls = [];
  const pool = { async query(sql) {
    calls.push(String(sql));
    return { rows: [{ event_id: 'abc', payload: {
      data: { source: 'live', location: 'Calgary' }
    } }] };
  } };
  await assert.rejects(flushHazardOutbox(pool, {
    async send() { throw Error('Kafka unavailable'); }
  }), /Kafka unavailable/);
  assert.ok(!calls.some(sql => sql.includes('UPDATE hazard_outbox')));
});
