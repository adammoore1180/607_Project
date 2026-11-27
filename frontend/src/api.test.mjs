import test from 'node:test';
import assert from 'node:assert/strict';
import { TOKEN_KEY, SESSION_ENDED_EVENT, getWarnings, getShelters, getMe, updateMe, loginWithGoogle, clearSession, publishDemoWeather } from './api.js';

const store = new Map();
const events = [];
globalThis.localStorage = { getItem: key => store.get(key) ?? null, setItem: (k, v) => store.set(k, v), removeItem: key => store.delete(key) };
globalThis.window = { dispatchEvent(event) { events.push(event.type); } };
const originalFetch = globalThis.fetch;
function json(body, status = 200) { return { ok: status >= 200 && status < 300, status, json: async () => body }; }

test('uncredentialed API requests use JSON headers without an Authorization header', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  store.clear();
  let observed;
  globalThis.fetch = async (path, options) => { observed = { path, options }; return json({ data: [] }); };
  assert.deepEqual(await getWarnings(), { data: [] });
  assert.equal(observed.path, '/api/warnings');
  assert.equal(observed.options.headers.Authorization, undefined);
  assert.equal(observed.options.headers['Content-Type'], 'application/json');
});
test('authorized requests send bearer token, preserve options and escape city query', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  store.set(TOKEN_KEY, 'abc');
  let observed;
  globalThis.fetch = async (path, options) => { observed = { path, options }; return json({ ok: true }); };
  await getShelters('Fort McMurray', { headers: { 'X-Trace': 'test' }, signal: 'dummy' });
  assert.equal(observed.path, '/api/shelters?city=Fort%20McMurray');
  assert.equal(observed.options.headers.Authorization, 'Bearer abc');
  assert.equal(observed.options.headers['X-Trace'], 'test');
  assert.equal(observed.options.signal, 'dummy');
});
test('profile update serializes JSON and selects PUT method', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let observed;
  globalThis.fetch = async (_path, opts) => { observed = opts; return json({ id: 'one' }); };
  await updateMe({ phone: '4035550100' });
  assert.equal(observed.method, 'PUT');
  assert.deepEqual(JSON.parse(observed.body), { phone: '4035550100' });
});
test('Google login and weather demo POST serialize correct request bodies', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (path, opts) => { calls.push([path, opts]); return json({ ok: true }); };
  await loginWithGoogle('google-credential');
  await publishDemoWeather({ location: 'Calgary', temperatureC: 38, windSpeedKmh: 80 });
  assert.equal(calls[0][0], '/api/auth/google');
  assert.deepEqual(JSON.parse(calls[0][1].body), { credential: 'google-credential' });
  assert.equal(calls[1][0], '/api/weather/demo');
  assert.equal(calls[1][1].method, 'POST');
});
test('401 error clears the expired session and dispatches a session-ended event', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  store.set(TOKEN_KEY, 'expired'); events.length = 0;
  globalThis.fetch = async () => json({ error: 'Expired token' }, 401);
  await assert.rejects(getMe(), /Expired token/);
  assert.equal(store.has(TOKEN_KEY), false);
  assert.deepEqual(events, [SESSION_ENDED_EVENT]);
});
test('older 401 response does not clear a newer login', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  store.set(TOKEN_KEY, 'old'); events.length = 0;
  globalThis.fetch = async () => { store.set(TOKEN_KEY, 'new'); return json({ error: 'Expired token' }, 401); };
  await assert.rejects(getMe(), /Expired token/);
  assert.equal(store.get(TOKEN_KEY), 'new');
  assert.deepEqual(events, []);
});
test('server errors fall back to HTTP status if error body is not valid JSON', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => { throw new Error('not JSON'); } });
  await assert.rejects(getMe(), /API error 503/);
});
test('explicit logout removes the token and notifies the application', () => {
  store.set(TOKEN_KEY, 'token'); events.length = 0;
  clearSession();
  assert.equal(store.has(TOKEN_KEY), false);
  assert.deepEqual(events, [SESSION_ENDED_EVENT]);
});
