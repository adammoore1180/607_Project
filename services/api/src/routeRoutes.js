import { Router } from 'express';
import { requireAuth } from './auth.js';
import { compareShelterRoutes, directionsToShelter } from './routing.js';

const router = Router();
const lastCompared = new Map();

router.post('/routes/compare', requireAuth, async (req, res, next) => {
  const now = Date.now();
  if (now - (lastCompared.get(req.userId) || 0) < 5000) {
    return res.status(429).json({ error: 'Wait a few seconds before searching for routes again.' });
  }
  lastCompared.set(req.userId, now);
  try {
    res.json(await compareShelterRoutes(req.body ?? {}));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
});

router.post('/routes/directions', requireAuth, async (req, res, next) => {
  try {
    res.json(await directionsToShelter(req.body ?? {}));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    next(error);
  }
});

export default router;
