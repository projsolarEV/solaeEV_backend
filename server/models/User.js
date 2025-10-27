import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, index: true },
  userType: { type: String, enum: ['priority', 'flexible'], required: true, default: 'priority' },
  vehicleId: { type: String },
  // Auth
  passwordHash: { type: String, required: true },
  // Public-facing customer ID shown/exported
  customerId: { type: String, required: true, unique: true, index: true },
}, { timestamps: true });

export default mongoose.model('User', UserSchema);
