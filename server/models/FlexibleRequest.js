import mongoose from 'mongoose';

const FlexibleRequestSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  date:   { type: String, required: true }, // YYYY-MM-DD
  requestedSlots: { type: Number, required: true, min: 0 },
}, { timestamps: true });

FlexibleRequestSchema.index({ userId: 1, date: 1 }, { unique: true });

export default mongoose.model('FlexibleRequest', FlexibleRequestSchema);
