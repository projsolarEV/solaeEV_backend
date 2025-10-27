// server/server.js
import express from 'express';
import mongoose from 'mongoose';
import morgan from 'morgan';
import cors from 'cors';
import dotenv from 'dotenv';

import auth from './routes/auth.js';
import prices from './routes/prices.js';
import bookings from './routes/bookings.js';
import exportsCsv from './routes/exports.js';
import profile from './routes/profile.js'; // <-- your new route
import milp from './routes/milp.js';

dotenv.config();

// 1) Create the app FIRST
const app = express();

// 2) Global middleware
app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Optional: fail fast if env missing
if (!process.env.MONGO_URI) {
  console.error('❌ MONGO_URI is missing. Create server/.env');
  process.exit(1);
}

// 3) Routes (after app exists)
app.use('/api/auth', auth);
app.use('/api/prices', prices);
app.use('/api/bookings', bookings);
app.use('/api/exports', exportsCsv);
app.use('/api/profile', profile); // <-- now it's safe
// Expose the algorithm/MILP endpoints
app.use('/api/milp', milp);

const PORT = process.env.PORT || 4000;

// 4) Start
async function start() {
  await mongoose.connect(process.env.MONGO_URI);
  app.listen(PORT, () => console.log(`API running on :${PORT}`));
}

start();
