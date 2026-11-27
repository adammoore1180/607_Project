import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalCity, normalizePhone, toPublicUser, requireAuth } from '../src/auth.js';
import jwt from 'jsonwebtoken';

test('normalizes Canadian ten-digit phone numbers in accepted display formats', () => {
  for (const phone of ['4035550100', '(403) 555-0100', '403-555-0100', '+1 403 555 0100', '14035550100']) {
    assert.equal(normalizePhone(phone), '+14035550100');
  }
});
test('rejects invalid phone values and extensions', () => {
  for (const phone of [null, 4035550100, '', '123', '403-555-0100 x5', '+44 4035550100', '403ABC0100']) {
    assert.equal(normalizePhone(phone), null);
  }
});
test('canonicalizes monitored city names without accepting unknown names', () => {
  assert.equal(canonicalCity('  cALGaRY '), 'Calgary');
  assert.equal(canonicalCity('aIRDRIE'), 'Airdrie');
  assert.equal(canonicalCity('Red Deer'), null);
  assert.equal(canonicalCity(undefined), null);
});
test('maps database user to public fields without leaking private columns', () => {
  const result = toPublicUser({ id: 'u1', name: 'Resident', email: 'u@example.test', phone: null, google_id: 'secret', notification_cities: ['Calgary'] });
  assert.deepEqual(result, { id: 'u1', name: 'Resident', email: 'u@example.test', phone: null, notificationCities: ['Calgary'], profileComplete: false });
  assert.equal('google_id' in result, false);
});
test('public user falls back to empty subscriptions and marks completed profile', () => {
  assert.deepEqual(toPublicUser({ id: 'u1', phone: '+14035550100' }).notificationCities, []);
  assert.equal(toPublicUser({ phone: '+14035550100' }).profileComplete, true);
});
test('authorization returns 503 when login is not configured', () => {
  const oldId = process.env.GOOGLE_CLIENT_ID;
  const oldSecret = process.env.JWT_SECRET;
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.JWT_SECRET;
  try {
    let status;
    const res = { status(s) { status = s; return this; }, json() { return this; } };
    requireAuth({ get: () => '' }, res, () => assert.fail('next should not be called'));
    assert.equal(status, 503);
  } finally {
    if (oldId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = oldId;
    if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret;
  }
});
test('authorization permits a valid signed token and rejects invalid tokens', () => {
  const oldId = process.env.GOOGLE_CLIENT_ID;
  const oldSecret = process.env.JWT_SECRET;
  process.env.GOOGLE_CLIENT_ID = 'test-id.apps.googleusercontent.com';
  process.env.JWT_SECRET = 'long-test-secret-at-least-16';
  try {
    const req = { get: () => `Bearer ${jwt.sign({ sub: 'user-42' }, process.env.JWT_SECRET)}` };
    let called = false;
    requireAuth(req, {}, () => { called = true; });
    assert.equal(called, true);
    assert.equal(req.userId, 'user-42');
    let status;
    const res = { status(s) { status = s; return this; }, json() { return this; } };
    requireAuth({ get: () => 'Bearer invalid' }, res, () => assert.fail('invalid auth'));
    assert.equal(status, 401);
  } finally {
    if (oldId === undefined) delete process.env.GOOGLE_CLIENT_ID; else process.env.GOOGLE_CLIENT_ID = oldId;
    if (oldSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = oldSecret;
  }
});
