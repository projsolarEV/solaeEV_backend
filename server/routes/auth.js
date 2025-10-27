import express from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import User from '../models/User.js';
import { writeFlexibleUsersCsv } from '../utils/flexibleCsv.js';
import { writePriorityCountsCsv } from '../utils/priorityCountsCsv.js';

const router = express.Router();

const signupSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  vehicleId: z.string().optional(),
});

// simple unique ID like EV-2025-6CH2Q9 (timestamp + base36)
function generateCustomerId() {
  const now = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `EV-${new Date().getFullYear()}-${now}${rand}`;
}

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), cid: user.customerId, type: user.userType, email: user.email }, // ← include email
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function todayColombo() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Colombo' }).format(new Date());
}

router.post('/signup', async (req, res) => {
  try {
    const body = signupSchema.parse(req.body);
    const exists = await User.findOne({ email: body.email });
    if (exists) return res.status(409).json({ error: 'Email already registered' });

    const passwordHash = await bcrypt.hash(body.password, 10);
    let customerId = generateCustomerId();
    while (await User.exists({ customerId })) customerId = generateCustomerId();

    const user = await User.create({
      name: body.name,
      email: body.email,
      vehicleId: body.vehicleId,
      passwordHash,
      customerId,
      // userType omitted here → defaults to 'priority'
    });

    // You can still return token, but client will NOT auto-login anymore
    const token = signToken(user);
    res.json({
      token,
      user: { _id: user._id, customerId: user.customerId, name: user.name, email: user.email, userType: user.userType }
    });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });

  const user = await User.findOne({ email });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

  const token = signToken(user);

  if (user.email === 'solarev@gmail.com') {
    const date = todayColombo();
    try {
      await writeFlexibleUsersCsv(date);
      console.info(`Flexible user export written to algorithm/FlexibleUsers.csv for ${date}`);
    } catch (err) {
      console.error('Failed to persist FlexibleUsers.csv', err);
    }
    try {
      await writePriorityCountsCsv(date);
      console.info(`Priority counts export written to algorithm/priorityUserAvailability.csv for ${date}`);
    } catch (err) {
      console.error('Failed to persist priorityUserAvailability.csv', err);
    }
  }

  res.json({ token, user: { _id: user._id, customerId: user.customerId, name: user.name, email: user.email, userType: user.userType } });
});

export default router;
