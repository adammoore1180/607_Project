// Optional live-stack end-to-end path: API -> Kafka -> detector -> PostgreSQL storage.
// Use ONLY with a disposable local Docker Compose stack; a unique synthetic city
// avoids notifying real users and all matching database rows are deleted afterward.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';

const requireApi = createRequire(new URL('../../services/api/package.json', import.meta.url));
const { Pool } = requireApi('pg');
const apiBase = process.env.WS_TEST_API_URL ?? 'http://127.0.0.1:3001';
const pgConfig = {
  host: process.env.POSTGRES_HOST ?? '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
  connectionTimeoutMillis: 5000
};

async function waitFor(fn, maxMs = 25000) {
  const stop = Date.now() + maxMs;
  let last;
  while (Date.now() < stop) {
    try { const value = await fn(); if (value) return value; }
    catch (error) { last = error; }
    await new Promise(resolve => setTimeout(resolve, 700));
  }
  throw new Error(`Pipeline timeout${last ? `: ${last.message}` : ''}`);
}

test('Pipeline: synthetic weather HTTP request becomes stored hazard and active warning', { timeout: 40000 }, async () => {
  assert.equal(process.env.WS_TEST_PIPELINE, '1');
  assert.equal(process.env.WS_ALLOW_INTEGRATION_WRITES, 'yes');
  const unique = `WS-Integration-${randomUUID()}`;
  const db = new Pool(pgConfig);
  let eventId;
  try {
    const health = await fetch(`${apiBase}/api/health`, { signal: AbortSignal.timeout(5000) });
    assert.equal(health.status, 200);
    const published = await fetch(`${apiBase}/api/weather/demo`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ location: unique, temperatureC: 42, windSpeedKmh: 5 }),
      signal: AbortSignal.timeout(5000)
    });
    assert.equal(published.status, 202);
    const body = await published.json();
    eventId = body.eventId;
    assert.ok(eventId);
    const found = await waitFor(async () => {
      const saved = await db.query(`SELECT event_id,hazard_type,status,location FROM hazard_events
        WHERE source_event_id=$1 AND location=$2`, [eventId, unique]);
      return saved.rows.some(row => /heat/i.test(row.hazard_type)) && saved.rows;
    });
    assert.ok(found.length >= 1);
    const warningsResponse = await fetch(`${apiBase}/api/warnings`, { signal: AbortSignal.timeout(5000) });
    assert.equal(warningsResponse.status, 200);
    const warnings = await warningsResponse.json();
    assert.ok(warnings.data.some(row => row.location === unique && /heat/i.test(row.hazardType)),
      'pipeline output did not appear in the active warnings API');
  } finally {
    // The topic retains input messages for its configured retention. Run only on
    // disposable infrastructure: a restarted consumer may replay retained input.
    try {
      await db.query('DELETE FROM hazard_events WHERE source_event_id=$1', [eventId ?? '']);
      await db.query(`DELETE FROM hazard_outbox WHERE payload->>'sourceEventId'=$1`, [eventId ?? '']);
      await db.query('DELETE FROM hazard_states WHERE location_key=$1 AND source=$2', [unique.toLowerCase(), 'simulated']);
      await db.query('DELETE FROM weather_cursors WHERE location_key=$1 AND source=$2', [unique.toLowerCase(), 'simulated']);
    } finally { await db.end(); }
  }
});
