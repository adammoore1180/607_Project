import test from 'node:test';
import assert from 'node:assert/strict';
import { isAlbertaCoordinate, compareShelterRoutes, directionsToShelter } from '../src/routing.js';

const shelter = { id: 's-1', name: 'Safe shelter', city: 'Calgary', longitude: -114.06, latitude: 51.05 };
const getDirectory = async () => ({ data: [shelter, { ...shelter, id: 'invalid', latitude: 95 }] });
const originalKey = process.env.ORS_API_KEY;
function withKey(fn) {
  process.env.ORS_API_KEY = 'mock-routing-key';
  return Promise.resolve().then(fn).finally(() => {
    if (originalKey === undefined) delete process.env.ORS_API_KEY;
    else process.env.ORS_API_KEY = originalKey;
  });
}
const compareInput = { address: '123 Main Street', city: 'Calgary', getDirectory };

test('accepts Alberta bounding coordinates and rejects out-of-range or NaN', () => {
  assert.equal(isAlbertaCoordinate(-114.07, 51.04), true);
  assert.equal(isAlbertaCoordinate(-100, 51), false);
  assert.equal(isAlbertaCoordinate(-114, NaN), false);
});
test('rejects unsupported routing city, mode and bad addresses', async () => {
  await assert.rejects(compareShelterRoutes({ ...compareInput, city: 'Vancouver' }), e => e.status === 400);
  await assert.rejects(compareShelterRoutes({ ...compareInput, mode: 'bicycle' }), e => e.status === 400);
  await assert.rejects(compareShelterRoutes({ ...compareInput, address: 'x' }), e => e.status === 400);
});
test('rejects unavailable mapped shelters without querying routing provider', async () => {
  await assert.rejects(compareShelterRoutes({ ...compareInput, getDirectory: async () => ({ data: [] }) }), e => e.status === 404);
});
test('missing routing API key gives an explicit 503 error', async () => {
  const previous = process.env.ORS_API_KEY; delete process.env.ORS_API_KEY;
  try {
    await assert.rejects(compareShelterRoutes(compareInput), e => e.status === 503);
  } finally { if (previous !== undefined) process.env.ORS_API_KEY = previous; }
});
test('compares routes using stubbed geocoder and matrix and filters invalid entries', async () => withKey(async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url: String(url), opts });
    return { ok: true, json: async () => String(url).includes('/matrix/')
      ? { distances: [[2500]], durations: [[600]] }
      : { features: [{ geometry: { coordinates: [-114.07, 51.04] }, properties: { label: 'Calgary address' } }] } };
  };
  const result = await compareShelterRoutes({ ...compareInput, fetchImpl });
  assert.equal(calls.length, 2);
  assert.equal(result.routes.length, 1);
  assert.equal(result.routes[0].durationMinutes, 10);
  assert.equal(result.routes[0].distanceKm, 2.5);
  assert.equal(result.origin.label, 'Calgary address');
  assert.equal(calls[1].opts.method, 'POST');
}));
test('outside-Alberta geocode is rejected', async () => withKey(async () => {
  await assert.rejects(compareShelterRoutes({ ...compareInput, fetchImpl: async () => ({ ok: true, json: async () => ({ features: [{ geometry: { coordinates: [-79.3, 43.6] } }] }) }) }), e => e.status === 422);
}));
test('incomplete matrix response returns provider error', async () => withKey(async () => {
  const fetchImpl = async url => ({ ok: true, json: async () => String(url).includes('/matrix/')
    ? { distances: [], durations: [] } : { features: [{ geometry: { coordinates: [-114.07, 51.04] } }] } });
  await assert.rejects(compareShelterRoutes({ ...compareInput, fetchImpl }), e => e.status === 502);
}));
test('directions validates shelter and origin and reports absent shelters', async () => {
  const basic = { city: 'Calgary', shelterId: 's-1', origin: { longitude: -114.07, latitude: 51.04 }, getDirectory };
  await assert.rejects(directionsToShelter({ ...basic, shelterId: '' }), e => e.status === 400);
  await assert.rejects(directionsToShelter({ ...basic, origin: { longitude: 0, latitude: 0 } }), e => e.status === 400);
  await assert.rejects(directionsToShelter({ ...basic, shelterId: 'missing' }), e => e.status === 404);
});
test('directions maps geometry into leaflet coordinate order and rounds distances', async () => withKey(async () => {
  const result = await directionsToShelter({ city: 'Calgary', shelterId: 's-1', origin: { longitude: -114.07, latitude: 51.04 }, getDirectory,
    fetchImpl: async () => ({ ok: true, json: async () => ({ features: [{ geometry: { coordinates: [[-114.07, 51.04], [-114.06, 51.05]] }, properties: { summary: { distance: 1240, duration: 421 }, segments: [{ steps: [{ instruction: 'Continue', distance: 103.8 }] }] } }] }) }) });
  assert.deepEqual(result.coordinates[0], [51.04, -114.07]);
  assert.equal(result.distanceKm, 1.2);
  assert.equal(result.durationMinutes, 7);
  assert.deepEqual(result.steps, [{ instruction: 'Continue', distanceM: 104 }]);
}));
test('invalid routing geometry returns a 502 provider response error', async () => withKey(async () => {
  await assert.rejects(directionsToShelter({ city: 'Calgary', shelterId: 's-1', origin: { longitude: -114.07, latitude: 51.04 }, getDirectory,
    fetchImpl: async () => ({ ok: true, json: async () => ({ features: [{ geometry: { coordinates: [] }, properties: {} }] }) }) }), e => e.status === 502);
}));
