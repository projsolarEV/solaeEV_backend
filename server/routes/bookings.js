import express from 'express';
import Booking from '../models/Booking.js';
import PriceSlot from '../models/PriceSlot.js';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

// GET /api/bookings?userId=...  (admin/general)
router.get('/', async (req, res) => {
  const { userId } = req.query;
  const q = userId ? { userId } : {};
  const bookings = await Booking.find(q).sort('-createdAt');
  res.json(bookings);
});

// Authenticated: GET /api/bookings/mine?date=YYYY-MM-DD
router.get('/mine', requireAuth, async (req, res) => {
  const { date } = req.query;
  const q = { userId: req.user.id };
  if (date) q.date = date;
  const bookings = await Booking.find(q).sort('-createdAt');
  res.json(bookings);
});

// GET /api/bookings/occupied?date=YYYY-MM-DD  (indexes set)
router.get('/occupied', async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date is required' });
  const bookings = await Booking.find({ date, status: 'active' }, { slots: 1, _id: 0 });
  const occupied = new Set();
  for (const b of bookings) for (const s of b.slots) occupied.add(s.index);
  res.json({ indexes: Array.from(occupied).sort((a, b) => a - b) });
});

// GET /api/bookings/occupiedCounts?date=YYYY-MM-DD
router.get('/occupiedCounts', async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date is required' });
  const bookings = await Booking.find({ date, status: 'active' }, { slots: 1, _id: 0 });
  const counts = {};
  for (const b of bookings) for (const s of b.slots) counts[s.index] = (counts[s.index] || 0) + 1;
  const locked = Object.entries(counts).filter(([_, c]) => c >= 6).map(([k]) => Number(k));
  res.json({ counts, locked });
});

// POST /api/bookings  { userId, date, slotIndexes: number[] }  (auth recommended)
router.post('/', requireAuth, async (req, res) => {
  const { userId, date, slotIndexes } = req.body;
  // enforce that userId matches token (prevent spoofing)
  if (!userId || userId !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
  if (!date || !Array.isArray(slotIndexes)) return res.status(400).json({ error: 'userId, date, slotIndexes required' });

  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.userType !== 'priority') return res.status(403).json({ error: 'Flexible users cannot book slots' });

  // capacity check (6 per slot)
  const existing = await Booking.find({ date, status: 'active', 'slots.index': { $in: slotIndexes } }, { slots: 1 });
  const counts = {};
  for (const b of existing) {
    for (const s of b.slots) {
      if (slotIndexes.includes(s.index)) counts[s.index] = (counts[s.index] || 0) + 1;
    }
  }
  const blocked = Object.entries(counts).filter(([_, c]) => c >= 6).map(([k]) => Number(k));
  if (blocked.length) {
    return res.status(409).json({ error: `Some slots are full (>=6): ${blocked.join(', ')}`, blocked });
  }

  const prices = await PriceSlot.find({ date, index: { $in: slotIndexes } });
  if (prices.length !== slotIndexes.length) return res.status(400).json({ error: 'Some slots missing' });

  const slots = prices.map(p => ({ index: p.index, priceAtBooking: p.price }));
  const total = Number(slots.reduce((s, x) => s + x.priceAtBooking, 0).toFixed(2));

  const booking = await Booking.create({ userId, date, slots, totalCost: total });
  res.json(booking);
});

// PATCH /api/bookings/:id/reduce  { removeIndexes: number[] }
router.patch('/:id/reduce', requireAuth, async (req, res) => {
  const { id } = req.params;
  const { removeIndexes } = req.body;
  const booking = await Booking.findById(id);
  if (!booking || booking.status !== 'active') return res.status(404).json({ error: 'Active booking not found' });
  if (booking.userId.toString() !== req.user.id) return res.status(403).json({ error: 'Forbidden' });

  booking.slots = booking.slots.filter(s => !removeIndexes.includes(s.index));
  booking.totalCost = Number(booking.slots.reduce((s, x) => s + x.priceAtBooking, 0).toFixed(2));
  await booking.save();
  res.json(booking);
});

// DELETE /api/bookings/:id  (cancel)
router.delete('/:id', requireAuth, async (req, res) => {
  const { id } = req.params;
  const booking = await Booking.findById(id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });
  if (booking.userId.toString() !== req.user.id) return res.status(403).json({ error: 'Forbidden' });
  booking.status = 'cancelled';
  await booking.save();
  res.json({ ok: true });
});

export default router;
