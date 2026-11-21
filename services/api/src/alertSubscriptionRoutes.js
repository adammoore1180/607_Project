import { Router } from 'express';
import { requireAuth, canonicalCity } from './auth.js';
import { db } from './db.js';
import { coordinates } from './liveWeather.js';

const router = Router();

// Returning the email from PostgreSQL prevents the client from choosing a
// recipient that is unrelated to its verified Google account.
router.get('/alert-subscription', requireAuth, async (req, res, next) => {
  try {
    const result = await db.query(`
      SELECT u.email,
             COALESCE(s.city, u.city) AS city,
             COALESCE(s.enabled, FALSE) AS enabled
      FROM users AS u
      LEFT JOIN hazard_email_subscriptions AS s ON s.user_id = u.id
      WHERE u.id = $1
    `, [req.userId]);
    if (!result.rows[0]) return res.status(401).json({ error: 'Account not found.' });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

// A user chooses their alert city and explicitly opts in/out. No free-form
// 'recipient' or 'email' parameter is accepted by this endpoint.
router.put('/alert-subscription', requireAuth, async (req, res, next) => {
  const city = canonicalCity(req.body?.city);
  const enabled = req.body?.enabled;
  if (!city || !Object.hasOwn(coordinates, city) || typeof enabled !== 'boolean') {
    return res.status(400).json({ error: 'Choose a monitored city and enable or disable notifications.' });
  }

  try {
    const result = await db.query(`
      INSERT INTO hazard_email_subscriptions (user_id, city, enabled)
      SELECT id, $2, $3 FROM users WHERE id = $1
      ON CONFLICT (user_id) DO UPDATE SET
        city = EXCLUDED.city,
        enabled = EXCLUDED.enabled,
        updated_at = NOW()
      RETURNING city, enabled
    `, [req.userId, city, enabled]);
    if (!result.rows[0]) return res.status(401).json({ error: 'Account not found.' });
    res.json(result.rows[0]);
  } catch (error) { next(error); }
});

export default router;
