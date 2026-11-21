// Transactional email to the verified address stored by Google sign-in.
// This does NOT send from the user's Gmail account or require Gmail scopes.
const EMAIL_URL = 'https://api.resend.com/emails';
const MAX_SUBJECT = 120;
const MAX_MESSAGE = 2000;

export function validateMessage({ subject, message } = {}) {
  if (typeof subject !== 'string' || !subject.trim() || subject.trim().length > MAX_SUBJECT) {
    return 'Subject must be between 1 and 120 characters.';
  }
  if (typeof message !== 'string' || !message.trim() || message.trim().length > MAX_MESSAGE) {
    return 'Message must be between 1 and 2000 characters.';
  }
  return null;
}

export async function sendEmailToUser({ user, subject, message, fetchImpl = fetch }) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    const error = new Error('Email is not configured. Set RESEND_API_KEY and EMAIL_FROM on the server.');
    error.status = 503;
    throw error;
  }

  if (!user?.email || typeof user.email !== 'string') {
    const error = new Error('No verified email is available for this account.');
    error.status = 400;
    throw error;
  }
  const validationError = validateMessage({ subject, message });
  if (validationError) {
    const error = new Error(validationError);
    error.status = 400;
    throw error;
  }

  const response = await fetchImpl(EMAIL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [user.email], // Always obtained from DB, NEVER from the request body.
      subject: subject.trim(),
      text: message.trim(),
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    // Don't pass provider details or credentials through to browsers.
    console.error(`Resend rejected email: HTTP ${response.status}`);
    const error = new Error('The email provider could not accept the message. Check its setup and try again.');
    error.status = 502;
    throw error;
  }
  const result = await response.json();
  return { id: result.id, to: user.email };
}
