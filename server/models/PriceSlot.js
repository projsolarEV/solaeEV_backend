import mongoose from 'mongoose';

const PriceSlotSchema = new mongoose.Schema({
  date: { type: String, required: true }, // YYYY-MM-DD (local TZ)
  index: { type: Number, required: true, min: 0, max: 95 },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  price: { type: Number, required: true },
}, { timestamps: true });

PriceSlotSchema.index({ date: 1, index: 1 }, { unique: true });

export default mongoose.model('PriceSlot', PriceSlotSchema);
