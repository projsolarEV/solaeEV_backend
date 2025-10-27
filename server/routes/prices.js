// server/routes/prices.js
import express from 'express';
import PriceSlot from '../models/PriceSlot.js';
import multer from 'multer';
import { parse } from 'csv-parse/sync';
import { requireAuth } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/admin.js';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// Helper to build 96 slots for a given date in Asia/Colombo
function buildDaySlots(dateStr) {
  const slots = [];
  const startOfDay = new Date(`${dateStr}T00:00:00+05:30`);
  for (let i = 0; i < 96; i++) {
    const start = new Date(startOfDay.getTime() + i * 15 * 60 * 1000);
    const end = new Date(start.getTime() + 15 * 60 * 1000);
    slots.push({ index: i, start, end });
  }
  return slots;
}

// GET /api/prices?date=YYYY-MM-DD
router.get('/', async (req, res) => {
  const date = req.query.date;
  if (!date) return res.status(400).json({ error: 'date (YYYY-MM-DD) is required' });
  let prices = await PriceSlot.find({ date }).sort('index');
  res.json(prices);
});

// Admin/demo: Seed prices if missing (sine + noise)
router.post('/seed', async (req, res) => {
  const { date } = req.body;
  if (!date) return res.status(400).json({ error: 'date required' });
  const exists = await PriceSlot.countDocuments({ date });
  if (exists) return res.json({ ok: true, message: 'Already seeded' });

  const base = 40; // baseline
  const slots = buildDaySlots(date).map(({ index, start, end }) => {
    const peakFactor = Math.sin((Math.PI * (index - 20)) / 32) ** 2; // evening peak
    const price = Math.round((base + 30 * peakFactor + (Math.random() * 6 - 3)) * 100) / 100;
    return { date, index, start, end, price };
  });
  await PriceSlot.insertMany(slots);
  res.json({ ok: true, inserted: slots.length });
});


router.post('/import-csv', requireAuth, requireAdmin, upload.single('file'), async (req, res) => {
  try {
    const { date, mode = 'merge' } = req.body;
    if (!date) return res.status(400).json({ error: 'date (YYYY-MM-DD) is required' });
    if (!req.file?.buffer) return res.status(400).json({ error: 'CSV file is required (field name "file")' });

    const text = req.file.buffer.toString('utf8');
    const rows = parse(text, { columns: true, skip_empty_lines: true, trim: true });

    // Normalize headers (lowercase keys)
    const norm = rows.map(r => {
      const o = {};
      for (const k of Object.keys(r)) o[k.toLowerCase().trim()] = String(r[k]).trim();
      return o;
    });

    // Build index->price map from CSV
    const idxToPrice = new Map();

    // Helper to parse HH:MM
    const parseHM = (s) => {
      const m = /^(\d{1,2}):(\d{2})$/.exec(s);
      if (!m) return null;
      const h = Number(m[1]); const min = Number(m[2]);
      if (h < 0 || h > 23 || ![0,15,30,45].includes(min)) return null;
      return h * 60 + min;
    };

    for (const r of norm) {
      let index = null;
      let price = Number(r.price);
      if (Number.isNaN(price)) continue;

      if ('slot' in r) {
        const slot1 = Number(r.slot);
        if (!Number.isInteger(slot1) || slot1 < 1 || slot1 > 96) continue;
        index = slot1 - 1;
      } else if ('index' in r) {
        const idx = Number(r.index);
        if (!Number.isInteger(idx) || idx < 0 || idx > 95) continue;
        index = idx;
      } else if ('start' in r && 'end' in r) {
        const sm = parseHM(r.start); const em = parseHM(r.end);
        if (sm == null || em == null) continue;
        // 15-minute slot index from start time
        index = Math.floor(sm / 15);
      } else if ('time' in r) {
        const sm = parseHM(r.time);
        if (sm == null) continue;
        index = Math.floor(sm / 15);
      }

      if (index != null) idxToPrice.set(index, price);
    }

    if (idxToPrice.size === 0) {
      return res.status(400).json({ error: 'No valid rows found. Expected columns like slot,price or index,price or start,end,price or time,price.' });
    }

    // Ensure slot docs exist for the date
    let existing = await PriceSlot.find({ date }).sort('index');
    if (existing.length === 0 || mode === 'replace') {
      // remove existing and rebuild
      await PriceSlot.deleteMany({ date });
      const slots = buildDaySlots(date).map(({ index, start, end }) => ({
        date, index, start, end, price: 0
      }));
      await PriceSlot.insertMany(slots);
      existing = await PriceSlot.find({ date }).sort('index');
    }

    // Apply prices
    const bulk = PriceSlot.collection.initializeUnorderedBulkOp();
    let updates = 0;
    for (const [idx, price] of idxToPrice.entries()) {
      bulk.find({ date, index: idx }).upsert().updateOne({
        $set: {
          date,
          index: idx,
          start: existing[idx]?.start ?? buildDaySlots(date)[idx].start,
          end: existing[idx]?.end ?? buildDaySlots(date)[idx].end,
          price: Number(price),
        }
      });
      updates++;
    }
    if (updates > 0) await bulk.execute();

    // Return the updated list
    const out = await PriceSlot.find({ date }).sort('index');
    res.json({ ok: true, date, updated: updates, count: out.length, prices: out });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

export default router;
