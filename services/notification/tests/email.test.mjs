import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAlertEmail, isMailerConfigured, isTransientError, sendEmail } from '../email.mjs';

const event = (eventType = 'HazardDetected') => ({ eventType, data: { hazardType: 'High wind', location: 'Calgary', severity: 'warning', reason: '<wind & rain>', observedAt: '2026-11-26T12:00:00Z' } });

test('formats new hazard notification subject, body and recipient', () => {
  const result = buildAlertEmail(event(), { email: 'resident@example.test', name: 'Casey' }, 'sentry@example.test');
  assert.match(result.subject, /Alert: High wind in Calgary/);
  assert.equal(result.to, 'resident@example.test');
  assert.match(result.text, /Hello Casey/);
  assert.equal(result.from, 'sentry@example.test');
});
test('uses Update prefix for a changed hazard and fallback greeting for missing name', () => {
  const message = buildAlertEmail(event('HazardUpdated'), { email: 'other@example.test' }, 'sender@example.test');
  assert.match(message.subject, /Update:/);
  assert.match(message.text, /Hello there/);
});
test('escapes untrusted hazard text in HTML without altering plain text', () => {
  const email = buildAlertEmail(event(), { name: 'A <script>', email: 'user@example.test' }, 'sender@example.test');
  assert.ok(email.html.includes('&lt;script&gt;'));
  assert.ok(email.html.includes('&lt;wind &amp; rain&gt;'));
  assert.ok(email.text.includes('<wind & rain>'));
});
test('requires all SMTP connection credentials', () => {
  assert.equal(isMailerConfigured({ host: 'smtp.example', user: 'a', pass: 'b' }), true);
  assert.equal(isMailerConfigured({ host: 'smtp.example', user: 'a', pass: '' }), false);
});
test('recognizes transient mailer error codes and temporary SMTP responses', () => {
  assert.equal(isTransientError({ code: 'ETIMEDOUT' }), true);
  assert.equal(isTransientError({ responseCode: 450 }), true);
  assert.equal(isTransientError({ responseCode: 550 }), false);
  assert.equal(isTransientError({ code: 'AUTH' }), false);
});
test('sendEmail returns success on first attempt', async () => {
  let count = 0;
  const result = await sendEmail({ sendMail: async () => { count++; return { id: 'sent' }; } }, { subject: 'demo' }, { delayMs: 0 });
  assert.equal(result.id, 'sent');
  assert.equal(count, 1);
});
test('sendEmail retries transient failures and eventually succeeds', async () => {
  let count = 0;
  const result = await sendEmail({ sendMail: async () => { if (++count < 3) throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); return { id: 'sent' }; } }, { subject: 'demo' }, { attempts: 3, delayMs: 0 });
  assert.equal(result.id, 'sent');
  assert.equal(count, 3);
});
test('sendEmail does not retry permanent errors', async () => {
  let attempts = 0;
  await assert.rejects(sendEmail({ sendMail: async () => { attempts++; throw new Error('bad credentials'); } }, {}, { attempts: 3, delayMs: 0 }), /bad credentials/);
  assert.equal(attempts, 1);
});
test('sendEmail stops after configured number of transient attempts', async () => {
  let count = 0;
  await assert.rejects(sendEmail({ sendMail: async () => { count++; throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }); } }, {}, { attempts: 2, delayMs: 0 }), /timeout/);
  assert.equal(count, 2);
});
