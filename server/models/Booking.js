import mongoose from 'mongoose';

const SlotBookedSchema = new mongoose.Schema({
  index: { type: Number, required: true },
  priceAtBooking: { type: Number, required: true },
});

const BookingSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: String, required: true }, // YYYY-MM-DD
  slots: { type: [SlotBookedSchema], default: [] },
  totalCost: { type: Number, required: true },
  status: { type: String, enum: ['active', 'cancelled'], default: 'active' },
}, { timestamps: true });

BookingSchema.index({ userId: 1, date: 1, status: 1 });

export default mongoose.model('Booking', BookingSchema);
