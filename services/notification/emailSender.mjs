import { createHash } from 'node:crypto';
import { buildHazardEmail } from './emailAlert.mjs';

const EMAIL_API_URL = 'https://api.resend.com/emails';

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export async function sendHazardEmail({ event, email, userId, fetchImpl = fetch }) {
  if (!emailConfigured()) throw new Error('RESEND_API_KEY and EMAIL_FROM must be configured.');
  const { subject, text } = buildHazardEmail(event);
  // One key per event+user. Resend suppresses repeated sends with this key
  // inside its provider retention window. Database state persists longer.
  const key = 'ws-hazard-' + createHash('sha256')
    .update(`${event.eventId}|${userId}`).digest('hex');

  const response = await fetchImpl(EMAIL_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [email],
      subject,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    // Provider errors are logged without API key or personally identifying data.
    const error = new Error(`Resend HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  const body = await response.json();
  if (!body.id) throw new Error('Resend did not return a delivery ID.');
  return body.id;
}
