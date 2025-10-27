import express from 'express';
import User from '../models/User.js';
import Booking from '../models/Booking.js';
import { requireAuth } from '../middleware/auth.js';
import { fetchFlexibleUserRows, buildFlexibleUsersCsv } from '../utils/flexibleCsv.js';
import { computePriorityCounts, buildPriorityCountsCsv } from '../utils/priorityCountsCsv.js';

const router = express.Router();

// helper: ensure only admin can access
function requireAdmin(req, res, next) {
  if (req.user?.email === 'solarev@gmail.com') return next();
  return res.status(403).json({ error: 'Forbidden (admin only)' });
}

// GET /api/exports/flexible.csv   (admin only)
router.get('/flexible.csv', requireAuth, requireAdmin, async (_req, res) => {
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="flexible.csv"');
  const users = await User.find({ userType: 'flexible' }, { customerId: 1 }).sort('customerId');
  res.write('customerId\n');
  for (const u of users) res.write(`${u.customerId}\n`);
  res.end();
});

// GET /api/exports/priority_counts.csv?date=YYYY-MM-DD  (admin only)
// CSV columns: slot,count  where slot is 1..96; count = number of priority users with an ACTIVE booking containing that slot (for the date)
router.get('/priority_counts.csv', requireAuth, requireAdmin, async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date is required' });

  const counts = await computePriorityCounts(date);

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="priorityUserAvailability.csv"');
  res.send(buildPriorityCountsCsv(counts));
});



router.get('/flexible_requests.csv', requireAuth, requireAdmin, async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date is required' });

  const rows = await fetchFlexibleUserRows(date);

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="FlexibleUsers.csv"');
  res.send(buildFlexibleUsersCsv(rows));
});

// GET /api/exports/priority_list.csv?date=YYYY-MM-DD  (admin only)
// CSV: customerId,slots   e.g. "[1,2,3]"
router.get('/priority_list.csv', requireAuth, requireAdmin, async (req, res) => {
  const { date } = req.query;
  if (!date) return res.status(400).json({ error: 'date is required' });

  const bookings = await Booking.find({ date, status: 'active' }).lean();
  const userIds = bookings.map(b => b.userId);
  const users = await User.find({ _id: { $in: userIds }, userType: 'priority' }, { customerId: 1 }).lean();
  const idMap = new Map(users.map(u => [u._id.toString(), u.customerId]));

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="priorityUserAvailability.csv"`);

  res.write('Time Slot,Number of Prioritized User\n');
  for (const b of bookings) {
    const cid = idMap.get(b.userId.toString());
    if (!cid) continue;
    const arr = JSON.stringify(b.slots.map(s => s.index).sort((a,b)=>a-b));
    res.write(`${cid},${arr}\n`);
  }
  res.end();
});


export default router;
