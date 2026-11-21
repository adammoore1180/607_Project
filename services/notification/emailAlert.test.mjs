import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldEmailHazard, buildHazardEmail } from './emailAlert.mjs';
import { sendHazardEmail } from './emailSender.mjs';

const now = Date.parse('2026-11-19T10:00:00Z');
const event = (overrides = {}) => ({
  eventId: 'unique-hazard-event-1',
  eventType: 'HazardDetected',
  raisedAt: new Date(now).toISOString(),
  data: {
    hazardType: 'High wind', location: 'Calgary', source: 'live',
    status: 'active', severity: 'warning', reason: 'Strong wind detected',
    observedAt: new Date(now - 5 * 60_000).toISOString(),
  },
  ...overrides,
});

test('new or updated live hazards email; cleared and duplicates do not', () => {
  assert.equal(shouldEmailHazard(event(), false, now), true);
  assert.equal(shouldEmailHazard(event({ eventType: 'HazardUpdated' }), false, now), true);
  assert.equal(shouldEmailHazard(event({ eventType: 'HazardCleared' }), false, now), false);
  assert.equal(shouldEmailHazard(event({ eventType: 'WeatherDataReceived' }), false, now), false);
  assert.equal(shouldEmailHazard(event({ data: { ...event().data, status: 'clear' } }), false, now), false);
});

test('simulated hazards require explicit opt-in and stale Kafka messages are ignored', () => {
  const simulation = event({ data: { ...event().data, source: 'simulated' } });
  assert.equal(shouldEmailHazard(simulation, false, now), false);
  assert.equal(shouldEmailHazard(simulation, true, now), true);
  assert.equal(shouldEmailHazard(event(), false, now + 3 * 60 * 60_000), false);
  assert.equal(shouldEmailHazard(event({ raisedAt: undefined }), false, now), false);
});

test('hazard email has appropriate subject and safety language', () => {
  const message = buildHazardEmail(event());
  assert.match(message.subject, /High wind in Calgary/);
  assert.match(message.text, /Severity: warning/);
  assert.match(message.text, /NOT an official emergency warning/);
  assert.match(buildHazardEmail(event({ eventType: 'HazardUpdated' })).subject, /Updated/);
});

test('Resend recipient comes from saved account and idempotency key is stable', async () => {
  const original = { key: process.env.RESEND_API_KEY, from: process.env.EMAIL_FROM };
  process.env.RESEND_API_KEY = 'test-key';
  process.env.EMAIL_FROM = 'Weather Sentry <alerts@example.org>';
  const seen = [];
  try {
    for (let i = 0; i < 2; i++) {
      const providerId = await sendHazardEmail({
        event: event(), email: 'login@gmail.com', userId: 'user-123',
        fetchImpl: async (url, options) => {
          assert.equal(url, 'https://api.resend.com/emails');
          assert.equal(options.headers.Authorization, 'Bearer test-key');
          const body = JSON.parse(options.body);
          assert.deepEqual(body.to, ['login@gmail.com']);
          seen.push(options.headers['Idempotency-Key']);
          return new Response(JSON.stringify({ id: 'resend-123' }), { status: 200 });
        },
      });
      assert.equal(providerId, 'resend-123');
    }
    assert.equal(seen[0], seen[1]);
  } finally {
    if (original.key === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = original.key;
    if (original.from === undefined) delete process.env.EMAIL_FROM;
    else process.env.EMAIL_FROM = original.from;
  }
});


test('skip reasons explain why an event is not emailed', async () => {
  const { emailSkipReason } = await import('./emailAlert.mjs');
  assert.equal(emailSkipReason(event(), false, now), null);
  const sim = event({ data: { ...event().data, source: 'simulated' } });
  assert.match(emailSkipReason(sim, false, now), /ENABLE_DEMO_EMAIL_ALERTS/);
  assert.match(emailSkipReason(event({ raisedAt: undefined }), false, now), /hazard-detection/);
  assert.match(emailSkipReason(event({ eventType: 'HazardCleared' }), false, now), /not emailed/);
});
