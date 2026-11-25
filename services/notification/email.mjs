import nodemailer from 'nodemailer';

// Network and SMTP 4xx failures are temporary; anything else will fail again.
const TRANSIENT_CODES = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
  'ESOCKET', 'ECONNECTION', 'EDNS'
]);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function createMailer(smtp) {
  return nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: false
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function buildAlertEmail(event, subscriber, from) {
  const {
    hazardType,
    location,
    severity,
    reason,
    observedAt
  } = event.data;

  const prefix = event.eventType === 'HazardUpdated'
    ? 'Update'
    : 'Alert';

  const subject =
    `Weather Sentry ${prefix}: ${hazardType} in ${location}`;

  const lines = [
    `Hello ${subscriber.name || 'there'},`,
    '',
    `Weather Sentry detected ${hazardType} in ${location}.`,
    `Severity: ${severity || 'unknown'}`,
    reason ? `Details: ${reason}` : null,
    `Observed at: ${observedAt}`,
    '',
    'This is an automated demo alert, not an official warning.'
  ].filter(line => line !== null);

  const html = lines
    .map(line => line ? `<p>${escapeHtml(line)}</p>` : '')
    .join('\n');

  return {
    from,
    to: subscriber.email,
    subject,
    text: lines.join('\n'),
    html
  };
}

export function isTransientError(error) {
  return TRANSIENT_CODES.has(error?.code) ||
    (error?.responseCode >= 400 && error?.responseCode < 500);
}

export async function sendEmail(
  mailer,
  message,
  { attempts = 3, delayMs = 1000 } = {}
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await mailer.sendMail(message);
    } catch (error) {
      if (attempt >= attempts || !isTransientError(error)) {
        throw error;
      }

      await sleep(delayMs * attempt);
    }
  }
}
