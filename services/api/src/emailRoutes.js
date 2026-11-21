import { Router } from 'express';
import { requireAuth } from './auth.js';
import { db } from './db.js';
import { sendEmailToUser, validateMessage } from './email.js';

const router = Router();
// Prototype throttle: one successful send per user per 60 seconds per API process.
// Production deployments should use a shared persistent limiter (e.g. Redis).
const lastSentAt = new Map();

router.post('/messages/email', requireAuth, async (req, res, next) => {
  const { subject, message } = req.body ?? {};
  const validationError = validateMessage({ subject, message });
  if (validationError) return res.status(400).json({ error: validationError });

  const now = Date.now();
  if (now - (lastSentAt.get(req.userId) || 0) < 60000) {
    return res.status(429).json({ error: 'Please wait one minute before sending another email.' });
  }

  try {
    const { rows } = await db.query('SELECT email FROM users WHERE id = $1', [req.userId]);
    if (!rows[0]) return res.status(401).json({ error: 'Account not found. Please log in again.' });

    // Reserve the slot before the network request to prevent parallel duplicate sends.
    lastSentAt.set(req.userId, Date.now());
    let result;
    try {
      result = await sendEmailToUser({ user: rows[0], subject, message });
    } catch (sendError) {
      lastSentAt.delete(req.userId);
      throw sendError;
    }
    return res.status(202).json({ status: 'accepted', ...result });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
});

export default router;
