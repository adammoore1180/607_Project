import test from 'node:test';
import assert from 'node:assert/strict';
import { recordedUnoccupied, getRoutableShelterLocations, getShelterDirectoryRaw, getShelterDirectory } from '../src/shelters.js';

test('historical unoccupied count subtracts usage from capacity', () => {
  assert.equal(recordedUnoccupied(100, 75), 25);
  assert.equal(recordedUnoccupied('100', '75'), 25);
});
test('historical count never returns negative beds', () => {
  assert.equal(recordedUnoccupied(10, 15), 0);
});
test('historical count returns null for unavailable or malformed values', () => {
  for (const invalid of [null, '', -1, 'unknown', undefined]) assert.equal(recordedUnoccupied(invalid, 2), null);
  assert.equal(recordedUnoccupied(10, null), null);
});
test('mapped shelter locations are valid numbers and filtered to chosen city', () => {
  const shelters = getRoutableShelterLocations('Calgary');
  assert.ok(shelters.length > 0);
  assert.ok(shelters.every(s => s.city === 'Calgary' && Number.isFinite(s.latitude) && Number.isFinite(s.longitude)));
});
test('unsupported shelter city fails with HTTP 400-equivalent error', async () => {
  await assert.rejects(getShelterDirectoryRaw('Vancouver'), e => e.status === 400);
});
test('Airdrie returns empty historical records without network access', async () => {
  const result = await getShelterDirectory('Airdrie');
  assert.equal(result.count, 0);
  assert.deepEqual(result.data, []);
});
test('Edmonton historical results preserve count and include mapped coordinates where available', async () => {
  const result = await getShelterDirectory('Edmonton');
  assert.equal(result.count, result.data.length);
  assert.equal(result.source, 'alberta-excel');
  assert.ok(result.data.every(s => s.city === 'Edmonton'));
});
