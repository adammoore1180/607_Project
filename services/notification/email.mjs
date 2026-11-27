import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

 
const TRANSIENT_CODES = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT',
  'ESOCKET', 'ECONNECTION', 'EDNS'
]);

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export function isMailerConfigured(smtp) {
  return Boolean(smtp.host && smtp.user && smtp.pass);
}

// Port 465 uses TLS from the start; 
export function createMailer(smtp) {
  // Load SMTP transport only when starting a mailer; pure formatting/retry tests
  // can run without an installed SMTP dependency or network connection.
  return require('nodemailer').createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    requireTLS: smtp.port !== 465,
    auth: { user: smtp.user, pass: smtp.pass }
  });
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function buildAlertEmail(event, recipient, from) {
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
    `Hello ${recipient.name || 'there'},`,
    '',
    `Weather Sentry detected ${hazardType} in ${location}.`,
    `Severity: ${severity || 'unknown'}`,
    reason ? `Details: ${reason}` : null,
    `Observed at: ${observedAt}`
  ].filter(line => line !== null);

  const html = lines
    .map(line => line ? `<p>${escapeHtml(line)}</p>` : '')
    .join('\n');

  return {
    from,
    to: recipient.email,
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
