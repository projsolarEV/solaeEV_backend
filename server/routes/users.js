import express from 'express';
import { z } from 'zod';
import User from '../models/User.js';

const router = express.Router();

const schema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  userType: z.enum(['priority', 'flexible']),
  vehicleId: z.string().optional(),
});

router.post('/', async (req, res) => {
  try {
    const body = schema.parse(req.body);
    const user = await User.findOneAndUpdate(
      { email: body.email },
      body,
      { new: true, upsert: true }
    );
    res.json(user);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

router.get('/', async (_req, res) => {
  const users = await User.find().sort('-createdAt');
  res.json(users);
});

export default router;
