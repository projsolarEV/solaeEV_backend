import path from 'path';
import fs from 'fs/promises';
import { fileURLToPath } from 'url';
import FlexibleRequest from '../models/FlexibleRequest.js';
import User from '../models/User.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ALGORITHM_DIR = path.resolve(__dirname, '..', '..', 'algorithm');
export const FLEXIBLE_USERS_CSV_PATH = path.join(ALGORITHM_DIR, 'FlexibleUsers.csv');

export async function fetchFlexibleUserRows(date) {
  const requests = await FlexibleRequest.find({ date }).lean();
  if (!requests.length) return [];

  const userIds = requests.map(r => r.userId);
  const users = await User.find(
    { _id: { $in: userIds }, userType: 'flexible' },
    { customerId: 1 }
  ).lean();

  const idMap = new Map(users.map(u => [u._id.toString(), u.customerId]));

  return requests
    .map((req) => {
      const customerId = idMap.get(req.userId.toString());
      if (!customerId) return null;
      return {
        customerId,
        requestedSlots: req.requestedSlots ?? 0
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.customerId.localeCompare(b.customerId));
}

export function buildFlexibleUsersCsv(rows) {
  const header = 'Flexible User ID,Number of Slots';
  const lines = rows.map((row, idx) => `FU_${idx + 1},${row.requestedSlots}`);
  return `${[header, ...lines].join('\n')}\n`;
}

export async function writeFlexibleUsersCsv(date, filePath = FLEXIBLE_USERS_CSV_PATH) {
  const rows = await fetchFlexibleUserRows(date);
  const csv = buildFlexibleUsersCsv(rows);
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, csv, 'utf8');
  return { filePath, rows };
}
