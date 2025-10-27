import path from 'path';
import fs from 'fs/promises';
import Booking from '../models/Booking.js';
import User from '../models/User.js';
import { ALGORITHM_DIR } from './flexibleCsv.js';

export const PRIORITY_COUNTS_CSV_PATH = path.join(ALGORITHM_DIR, 'priorityUserAvailability.csv');

export async function computePriorityCounts(date) {
  const bookings = await Booking.find({ date, status: 'active' }).lean();
  const priorityUsers = await User.find({ userType: 'priority' }, { _id: 1 }).lean();
  const prioritySet = new Set(priorityUsers.map((u) => u._id.toString()));

  const counts = Array(96).fill(0);
  for (const booking of bookings) {
    if (!prioritySet.has(booking.userId?.toString())) continue;
    for (const slot of booking.slots || []) {
      const idx = slot?.index;
      if (Number.isInteger(idx) && idx >= 0 && idx < 96) counts[idx] += 1;
    }
  }
  return counts;
}

export function buildPriorityCountsCsv(counts) {
  const header = 'Time Slot,Number of Prioritized User';
  const rows = counts.map((count, idx) => `${idx + 1},${count}`);
  return `${[header, ...rows].join('\n')}\n`;
}

export async function writePriorityCountsCsv(date, filePath = PRIORITY_COUNTS_CSV_PATH) {
  const counts = await computePriorityCounts(date);
  const csv = buildPriorityCountsCsv(counts);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, csv, 'utf8');
  return { filePath, counts };
}
