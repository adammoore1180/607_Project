import test from 'node:test';
import assert from 'node:assert/strict';
import { coordinates } from '../monitoredCities.mjs';
import { createUserTableSql } from '../userSchema.mjs';
import { createHazardTableSql, createHazardStateSql } from '../hazardSchema.mjs';

test('monitored cities have finite Alberta coordinates', () => {
  assert.deepEqual(Object.keys(coordinates).sort(), ['Airdrie', 'Calgary', 'Edmonton', 'Lethbridge']);
  for (const value of Object.values(coordinates)) {
    assert.ok(Number.isFinite(value.latitude) && value.latitude >= 49 && value.latitude <= 60);
    assert.ok(Number.isFinite(value.longitude) && value.longitude >= -120 && value.longitude <= -110);
  }
});
test('user schema seeds monitored city names and enforces subscription uniqueness', () => {
  for (const city of Object.keys(coordinates)) assert.ok(createUserTableSql.includes(`'${city}'`));
  assert.match(createUserTableSql, /PRIMARY KEY \(user_id, city_id\)/);
});
test('hazard storage schema enforces unique events and state location keys', () => {
  assert.match(createHazardTableSql, /event_id TEXT PRIMARY KEY/);
  assert.match(createHazardStateSql, /PRIMARY KEY \(\s*location_key,\s*source,\s*hazard_type/s);
  assert.match(createHazardStateSql, /hazard_outbox/);
});
