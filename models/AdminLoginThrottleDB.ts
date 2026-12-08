import mongoose from "mongoose";
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  failures: { type: Number, required: true, default: 0 },
  blockedUntil: { type: Date, default: null },
  expiresAt: { type: Date, required: true },
}, { versionKey: false });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.models.AdminLoginThrottleDB || mongoose.model("AdminLoginThrottleDB", schema);
