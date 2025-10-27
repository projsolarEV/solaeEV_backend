import express from 'express';
import { requireAuth } from '../middleware/auth.js';
import User from '../models/User.js';

const router = express.Router();

import FlexibleRequest from '../models/FlexibleRequest.js';

// POST /api/profile/flexible-request  { date: "YYYY-MM-DD", requestedSlots: number }
router.post('/flexible-request', requireAuth, async (req, res) => {
  const { date, requestedSlots } = req.body ?? {};
  if (!date || typeof requestedSlots !== 'number')
    return res.status(400).json({ error: 'date and requestedSlots required' });

  const doc = await FlexibleRequest.findOneAndUpdate(
    { userId: req.user.id, date },
    { $set: { requestedSlots } },
    { new: true, upsert: true }
  );

  res.json({ ok: true, request: doc });
});

// GET /api/profile/flexible-request?date=YYYY-MM-DD  (fetch my request for a date)
router.get('/flexible-request', requireAuth, async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date required' });
  const doc = await FlexibleRequest.findOne({ userId: req.user.id, date });
  res.json({ request: doc || null });
});

// POST /api/profile/register-flexible
router.post('/register-flexible', requireAuth, async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.userType === 'flexible') return res.json({
    ok: true,
    user: { _id: user._id, customerId: user.customerId, name: user.name, email: user.email, userType: user.userType }
  });

  user.userType = 'flexible';
  await user.save();
  return res.json({
    ok: true,
    user: { _id: user._id, customerId: user.customerId, name: user.name, email: user.email, userType: user.userType }
  });
});

export default router;
