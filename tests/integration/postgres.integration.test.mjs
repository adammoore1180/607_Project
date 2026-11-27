// Real PostgreSQL integration checks. Requires an explicitly authorized disposable DB.
// Every table and row is created inside a temporary schema, dropped after the run.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { createHazardTableSql, createHazardStateSql } from '../../shared/hazardSchema.mjs';
import { createUserTableSql } from '../../shared/userSchema.mjs';
import { notificationSchemaSql } from '../../services/notification/schema.mjs';
import { findRecipientsForLocation } from '../../services/notification/recipients.mjs';
import { persistHazardEvent } from '../../services/warning-storage/eventStorage.mjs';
import { recordWeatherState } from '../../services/hazard-detection/hazardState.mjs';

const requireApi = createRequire(new URL('../../services/api/package.json', import.meta.url));
const { Pool } = requireApi('pg');

const dbOptions = {
  host: process.env.POSTGRES_HOST ?? '127.0.0.1',
  port: Number(process.env.POSTGRES_PORT ?? '5432'),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
  connectionTimeoutMillis: 5000,
};

const schema = `ws_it_${randomUUID().replaceAll('-', '')}`;
let admin;
let pool;


function weather(id, location, temperatureC, observedAt) {
  return {
    eventType: 'WeatherDataReceived', eventId: id,
    data: { location, temperatureC, windSpeedKmh: 4, observedAt, source: 'simulated' }
  };
}

before(async () => {
  if (process.env.WS_INTEGRATION !== '1' || process.env.WS_ALLOW_INTEGRATION_WRITES !== 'yes') {
    throw new Error('Run through npm run test:integration with WS_ALLOW_INTEGRATION_WRITES=yes');
  }
  admin = new Pool({ ...dbOptions, max: 1 });
  await admin.query(`CREATE SCHEMA "${schema}"`);
  // search_path is bound at connection creation, not via an unsafe shared connection.
  pool = new Pool({ ...dbOptions, options: `-c search_path=${schema},public`, max: 2 });
  await pool.query(createHazardTableSql);
  await pool.query(createHazardStateSql);
  await pool.query(createUserTableSql);
  await pool.query(notificationSchemaSql);
});

after(async () => {
  try { await pool?.end(); } finally {
    try { await admin?.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
    finally { await admin?.end(); }
  }
});

test('PostgreSQL: creates all production tables and seeds monitored cities', async () => {
  const { rows } = await pool.query(`SELECT to_regclass('hazard_events') AS events,
    to_regclass('hazard_states') AS states, to_regclass('users') AS users,
    to_regclass('notification_log') AS notifications`);
  assert.ok(Object.values(rows[0]).every(Boolean), 'a production table is missing');
  const cities = await pool.query('SELECT name FROM cities');
  assert.ok(cities.rows.some(row => row.name === 'Calgary'));
});

async function createHeatFixture() {
  const location = `Integration-Test-${randomUUID()}`;
  const heatEvent = weather(randomUUID(), location, 42, new Date(Date.now() - 5000).toISOString());
  const first = await recordWeatherState(pool, heatEvent);
  assert.equal(first.skipped, false);
  assert.ok(first.published >= 1, 'no heat hazard was detected');
  const outbox = await pool.query(`SELECT payload FROM hazard_outbox WHERE payload->>'sourceEventId'=$1`, [heatEvent.eventId]);
  const hazardTransition = outbox.rows.find(row => /heat/i.test(row.payload.data.hazardType))?.payload;
  assert.ok(hazardTransition, 'a heat transition is missing from the outbox');
  return { heatEvent, hazardTransition, locationKey: location.toLowerCase() };
}

test('PostgreSQL: detects and records a heat transition, suppresses a duplicate observation', async () => {
  const { heatEvent, locationKey } = await createHeatFixture();
  const states = await pool.query(`SELECT * FROM hazard_states WHERE location_key=$1 AND status='active'`, [locationKey]);
  assert.ok(states.rows.some(row => /heat/i.test(row.hazard_type)));
  const before = await pool.query(`SELECT event_id FROM hazard_outbox WHERE payload->>'sourceEventId'=$1 ORDER BY event_id`, [heatEvent.eventId]);
  assert.deepEqual(await recordWeatherState(pool, heatEvent), { skipped: true, published: 0 });
  const after = await pool.query(`SELECT event_id FROM hazard_outbox WHERE payload->>'sourceEventId'=$1 ORDER BY event_id`, [heatEvent.eventId]);
  assert.deepEqual(after.rows, before.rows);
});

test('PostgreSQL: storage consumer insertion is idempotent on a repeated Kafka event', async () => {
  const { heatEvent, hazardTransition } = await createHeatFixture();
  const raw = JSON.stringify(hazardTransition);
  await persistHazardEvent(pool, raw);
  await persistHazardEvent(pool, raw);
  const result = await pool.query('SELECT event_id, status, payload FROM hazard_events WHERE event_id=$1', [hazardTransition.eventId]);
  assert.equal(result.rowCount, 1);
  assert.equal(result.rows[0].status, 'active');
  assert.equal(result.rows[0].payload.data.location, heatEvent.data.location);
});

test('PostgreSQL: a later safe observation clears the previous active hazard', async () => {
  const { heatEvent, hazardTransition, locationKey } = await createHeatFixture();
  const clear = weather(randomUUID(), heatEvent.data.location, 15, new Date(Date.parse(heatEvent.data.observedAt) + 1500).toISOString());
  const result = await recordWeatherState(pool, clear);
  assert.ok(result.published >= 1);
  const state = await pool.query(`SELECT status FROM hazard_states WHERE location_key=$1 AND hazard_type=$2`, [locationKey, hazardTransition.data.hazardType]);
  assert.equal(state.rows[0]?.status, 'clear');
});

test('PostgreSQL: city subscribers resolve through users, cities and join table', async () => {
  const email = `it-${randomUUID()}@example.invalid`;
  const user = await pool.query(`INSERT INTO users (google_id,email,name) VALUES ($1,$2,$3) RETURNING id`,
    [randomUUID(), email, 'Test Recipient']);
  await pool.query(`INSERT INTO user_notification_cities (user_id,city_id)
    SELECT $1,id FROM cities WHERE name='Calgary'`, [user.rows[0].id]);
  const calgary = await findRecipientsForLocation(pool, 'calgary');
  assert.ok(calgary.some(row => row.email === email));
  const edmonton = await findRecipientsForLocation(pool, 'Edmonton');
  assert.ok(!edmonton.some(row => row.email === email));
  await pool.query('DELETE FROM users WHERE id=$1', [user.rows[0].id]);
  const joins = await pool.query('SELECT 1 FROM user_notification_cities WHERE user_id=$1', [user.rows[0].id]);
  assert.equal(joins.rowCount, 0, 'user subscriptions did not cascade on deletion');
});

test('PostgreSQL: notification log prevents duplicate event/recipient pairs', async () => {
  const eventId = randomUUID();
  const email = 'it-recipient@example.invalid';
  await pool.query(`INSERT INTO notification_log (event_id,recipient_email,status) VALUES ($1,$2,'sent')`, [eventId,email]);
  await assert.rejects(() => pool.query(`INSERT INTO notification_log (event_id,recipient_email,status) VALUES ($1,$2,'sent')`, [eventId,email]),
    error => error?.code === '23505');
});

test('PostgreSQL: invalid observation rolls back all state changes', async () => {
  const unique = `bad-time-${randomUUID()}`;
  await assert.rejects(() => recordWeatherState(pool, weather(randomUUID(), unique, 42, 'not-a-date')));
  const states = await pool.query('SELECT 1 FROM hazard_states WHERE location_key=$1', [unique]);
  const cursors = await pool.query('SELECT 1 FROM weather_cursors WHERE location_key=$1', [unique]);
  assert.equal(states.rowCount, 0);
  assert.equal(cursors.rowCount, 0);
});
