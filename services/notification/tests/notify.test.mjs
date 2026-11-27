import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldNotify, handleHazardEvent } from '../notify.mjs';
import { findRecipientsForLocation } from '../recipients.mjs';

const event = (overrides = {}) => ({ eventType: 'HazardDetected', eventId: 'event-001', data: { status: 'active', location: 'Calgary', hazardType: 'High wind', severity: 'warning', observedAt: '2026-11-26T12:00:00Z' }, ...overrides });
function mockDb({ recipients = [{ email: 'one@example.test', name: 'Pat' }], sent = [], failInsert = false } = {}) {
  const calls = [];
  return { calls, query: async (sql, args) => {
    calls.push({ sql, args });
    if (sql.includes('SELECT DISTINCT')) return { rows: recipients };
    if (sql.includes('SELECT 1 FROM notification_log')) return { rows: sent.includes(args[1]) ? [{}] : [] };
    if (sql.includes('INSERT INTO notification_log') && failInsert) throw new Error('database unavailable');
    return { rows: [] };
  } };
}
test('only active detected and updated events trigger email notifications', () => {
  assert.equal(shouldNotify(event()), true);
  assert.equal(shouldNotify(event({ eventType: 'HazardUpdated' })), true);
  assert.equal(shouldNotify(event({ eventType: 'HazardCleared' })), false);
  assert.equal(shouldNotify(event({ data: { status: 'clear', location: 'Calgary', hazardType: 'High wind' } })), false);
  assert.equal(shouldNotify(null), false);
  assert.equal(shouldNotify(event({ eventId: 4 })), false);
});
test('recipient lookup parameterizes the city and deduplicates email identities in SQL', async () => {
  const db = mockDb();
  const rows = await findRecipientsForLocation(db, 'Calgary');
  assert.equal(rows[0].email, 'one@example.test');
  assert.deepEqual(db.calls[0].args, ['Calgary']);
  assert.match(db.calls[0].sql, /DISTINCT ON \(lower\(u.email\)\)/);
});
test('inactive event never accesses database or mailer', async () => {
  const db = mockDb();
  assert.deepEqual(await handleHazardEvent(event({ eventType: 'HazardCleared' }), { db, mailer: { sendMail: () => assert.fail('no mail') } }), { sent: 0, failed: 0, skipped: 0 });
  assert.equal(db.calls.length, 0);
});
test('sends only subscribed users and records sent delivery', async () => {
  const db = mockDb(); const messages = [];
  const result = await handleHazardEvent(event(), { db, mailer: { sendMail: async mail => { messages.push(mail); } }, from: 'sender@example.test' });
  assert.deepEqual(result, { sent: 1, failed: 0, skipped: 0 });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, 'one@example.test');
  assert.ok(db.calls.some(c => c.sql.includes('INSERT INTO notification_log') && c.args[2] === 'sent'));
});
test('skips recipients already emailed for the same event ID', async () => {
  const db = mockDb({ sent: ['one@example.test'] });
  const result = await handleHazardEvent(event(), { db, mailer: { sendMail: () => assert.fail('duplicate') } });
  assert.deepEqual(result, { sent: 0, failed: 0, skipped: 1 });
});
test('failed mail is recorded and processing continues to the next recipient', async () => {
  const db = mockDb({ recipients: [{ email: 'broken@example.test' }, { email: 'good@example.test' }] });
  const errors = [];
  const result = await handleHazardEvent(event(), { db, from: 'sender@example.test', sendOptions: { attempts: 1, delayMs: 0 },
    log: { error: message => errors.push(message) },
    mailer: { sendMail: async message => { if (message.to === 'broken@example.test') throw new Error('SMTP rejected'); } } });
  assert.deepEqual(result, { sent: 1, failed: 1, skipped: 0 });
  assert.equal(errors.length, 1);
  assert.equal(db.calls.filter(c => c.sql.includes('INSERT INTO notification_log')).length, 2);
});
