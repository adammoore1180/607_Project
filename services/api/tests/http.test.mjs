import test, { after } from 'node:test';
import assert from 'node:assert/strict';

// HTTP-level tests. Install API dependencies with `npm ci` in services/api.
// Requests below intentionally avoid Kafka/DB: validation failures should
// be rejected before the app attempts to contact external services.
process.env.GOOGLE_CLIENT_ID ||= 'test-client-id.apps.googleusercontent.com';
process.env.JWT_SECRET ||= 'test-secret-at-least-sixteen-characters';

let app;
let jwt;
try {
  ({ default: app } = await import('../src/app.js'));
  ({ default: jwt } = await import('jsonwebtoken'));
} catch (error) {
  // Allow the repository-wide lightweight test command to run offline.
  // In a properly installed API package this must not silently skip.
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  test('API dependencies are installed (required for HTTP tests)', { skip:
    'Run npm ci in services/api, then npm test to enable API HTTP tests' }, () => {});
}

if (app && jwt) {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    if (server.listening) {
        resolve();
        return;
    }

    server.once('listening', resolve);
    server.once('error', reject);
});
  after(() => new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve())));
  const address = () => `http://127.0.0.1:${server.address().port}`;
  const request = async (route, method = 'GET', body, bearer) => {
    const response = await fetch(address() + route, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {})
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    return { status: response.status, body: await response.json() };
  };
  const valid = { location: 'Calgary', temperatureC: 20, windSpeedKmh: 15 };
  const token = () => jwt.sign({ sub: 'test-user' }, process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' });

  test('health endpoint returns service status', async () => {
    const result = await request('/api/health');
    assert.equal(result.status, 200);
    assert.equal(result.body.status, 'ok');
    assert.equal(result.body.service, 'weather-sentry-api');
  });
  test('invalid wind speed returns 400 before Kafka is contacted', async () => {
    const result = await request('/api/weather/demo', 'POST', { ...valid, windSpeedKmh: -1 });
    assert.equal(result.status, 400);
  });
  test('empty location returns 400', async () => {
    assert.equal((await request('/api/weather/demo', 'POST', { ...valid, location: ' ' })).status, 400);
  });
  test('missing temperature returns 400', async () => {
    const { temperatureC, ...missing } = valid;
    assert.equal((await request('/api/weather/demo', 'POST', missing)).status, 400);
  });
  test('humidity over 100 percent returns 400', async () => {
    const result = await request('/api/weather/demo', 'POST', { ...valid, humidityPercent: 101 });
    assert.equal(result.status, 400);
    assert.match(result.body.error, /humidityPercent/);
  });
  test('negative rainfall forecast returns 400', async () => {
    assert.equal((await request('/api/weather/demo', 'POST', { ...valid, rainNext24hMm: -1 })).status, 400);
  });
  test('noninteger weather code returns 400', async () => {
    assert.equal((await request('/api/weather/demo', 'POST', { ...valid, weatherCode: 95.5 })).status, 400);
  });
  test('invalid hail-supported flag returns 400', async () => {
    assert.equal((await request('/api/weather/demo', 'POST', { ...valid, hailCodeSupported: 'yes' })).status, 400);
  });
  test('profile endpoint without token returns 401', async () => {
    assert.equal((await request('/api/me')).status, 401);
  });
  test('profile endpoint with invalid JWT returns 401', async () => {
    assert.equal((await request('/api/me', 'GET', undefined, 'not.a.jwt')).status, 401);
  });
  test('profile endpoint with expired JWT returns 401', async () => {
    const expired = jwt.sign({ sub: 'test-user', exp: 1 }, process.env.JWT_SECRET,
      { algorithm: 'HS256' });
    assert.equal((await request('/api/me', 'GET', undefined, expired)).status, 401);
  });
  test('malformed Google sign-in request returns 400', async () => {
    assert.equal((await request('/api/auth/google', 'POST', { credential: 'short' })).status, 400);
  });
  test('profile rejects city outside supported list before database update', async () => {
    const result = await request('/api/me', 'PUT', {
      name: 'Test', phone: '403-555-0100', city: 'Vancouver'
    }, token());
    assert.equal(result.status, 400);
    assert.match(result.body.error, /Alberta/);
  });
  test('profile rejects latitude above 90 before database update', async () => {
    const result = await request('/api/me', 'PUT', {
      name: 'Test', phone: '403-555-0100', city: 'Calgary', latitude: 95, longitude: -114
    }, token());
    assert.equal(result.status, 400);
  });
  test('profile requires latitude and longitude together', async () => {
    assert.equal((await request('/api/me', 'PUT', {
      phone: '403-555-0100', city: 'Calgary', latitude: 51
    }, token())).status, 400);
  });
  test('unknown endpoint returns 404', async () => {
    assert.equal((await request('/api/this-does-not-exist')).status, 404);
  });
}
