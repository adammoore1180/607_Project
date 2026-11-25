import test from 'node:test';
import assert from 'node:assert/strict';

import { shouldNotify, handleHazardEvent } from './notify.mjs';
import { buildAlertEmail, isTransientError } from './email.mjs';

const hazard = (overrides = {}) => ({
  eventType: 'HazardDetected',
  eventId: 'evt-1',
  sourceEventId: 'weather-1',
  data: {
    hazardType: 'Extreme heat',
    location: 'Calgary',
    status: 'active',
    severity: 'warning',
    reason: 'Temperature 38 °C',
    observedAt: '2026-11-24T12:00:00.000Z'
  },
  ...overrides
});

// Minimal stand-in for pg: subscribers in memory, notification_log as a Map.
function fakeDb(subscribers) {
  const log = new Map();

  return {
    log,
    async query(sql, params) {
      if (sql.includes('FROM notification_subscribers')) {
        const location = params[0].toLowerCase();
        return {
          rows: subscribers.filter(s =>
            !s.locations.length ||
            s.locations.some(l => l.toLowerCase() === location))
        };
      }

      if (sql.includes('FROM notification_log')) {
        const status = log.get(`${params[0]}|${params[1]}`);
        return { rows: status === 'sent' ? [{}] : [] };
      }

      if (sql.includes('INSERT INTO notification_log')) {
        log.set(`${params[0]}|${params[1]}`, params[2]);
        return { rows: [] };
      }

      throw new Error(`Unexpected query: ${sql}`);
    }
  };
}

function fakeMailer({ failFor = [] } = {}) {
  const sent = [];

  return {
    sent,
    async sendMail(message) {
      if (failFor.includes(message.to)) {
        throw Object.assign(new Error('Mailbox unavailable'), { responseCode: 550 });
      }
      sent.push(message);
      return { messageId: `id-${sent.length}` };
    }
  };
}

const quietLog = { error() {} };

test('shouldNotify accepts new and updated active hazards only', () => {
  assert.equal(shouldNotify(hazard()), true);
  assert.equal(shouldNotify(hazard({ eventType: 'HazardUpdated' })), true);
  assert.equal(shouldNotify(hazard({ eventType: 'HazardCleared' })), false);
  assert.equal(
    shouldNotify(hazard({ data: { ...hazard().data, status: 'clear' } })),
    false
  );
  assert.equal(shouldNotify({ eventType: 'HazardDetected' }), false);
  assert.equal(shouldNotify(null), false);
});

test('emails subscribers for the location and subscribers of all locations', async () => {
  const db = fakeDb([
    { id: 1, email: 'calgary@example.com', name: 'Cal', locations: ['calgary'] },
    { id: 2, email: 'all@example.com', name: null, locations: [] },
    { id: 3, email: 'edmonton@example.com', name: null, locations: ['Edmonton'] }
  ]);
  const mailer = fakeMailer();

  const result = await handleHazardEvent(hazard(), { db, mailer, from: 'test@local' });

  assert.deepEqual(result, { sent: 2, failed: 0, skipped: 0 });
  assert.deepEqual(
    mailer.sent.map(m => m.to),
    ['calgary@example.com', 'all@example.com']
  );
});

test('a replayed event is not emailed twice', async () => {
  const db = fakeDb([{ id: 1, email: 'a@example.com', name: null, locations: [] }]);
  const mailer = fakeMailer();
  const deps = { db, mailer, from: 'test@local' };

  await handleHazardEvent(hazard(), deps);
  const replay = await handleHazardEvent(hazard(), deps);

  assert.deepEqual(replay, { sent: 0, failed: 0, skipped: 1 });
  assert.equal(mailer.sent.length, 1);
});

test('one failed email is recorded and does not stop the others', async () => {
  const db = fakeDb([
    { id: 1, email: 'bad@example.com', name: null, locations: [] },
    { id: 2, email: 'good@example.com', name: null, locations: [] }
  ]);
  const mailer = fakeMailer({ failFor: ['bad@example.com'] });

  const result = await handleHazardEvent(hazard(), {
    db, mailer, from: 'test@local', log: quietLog
  });

  assert.deepEqual(result, { sent: 1, failed: 1, skipped: 0 });
  assert.equal(db.log.get('evt-1|1'), 'failed');
  assert.equal(db.log.get('evt-1|2'), 'sent');
});

test('alert email includes the hazard details and escapes HTML', () => {
  const event = hazard({
    data: { ...hazard().data, location: '<b>Calgary</b>' }
  });

  const email = buildAlertEmail(event, { email: 'a@example.com', name: 'Ann' }, 'test@local');

  assert.equal(email.to, 'a@example.com');
  assert.equal(email.subject, 'Weather Sentry Alert: Extreme heat in <b>Calgary</b>');
  assert.match(email.text, /Severity: warning/);
  assert.match(email.text, /Temperature 38 °C/);
  assert.match(email.html, /&lt;b&gt;Calgary&lt;\/b&gt;/);
  assert.doesNotMatch(email.html, /<b>/);
});

test('network errors and SMTP 4xx are retryable; 5xx is not', () => {
  assert.equal(isTransientError({ code: 'ECONNREFUSED' }), true);
  assert.equal(isTransientError({ responseCode: 421 }), true);
  assert.equal(isTransientError({ responseCode: 550 }), false);
  assert.equal(isTransientError(new Error('other')), false);
});
