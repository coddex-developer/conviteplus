import mongoose from "mongoose";
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  count: { type: Number, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });
export default mongoose.models.TicketScanRateDB || mongoose.model("TicketScanRateDB", schema);
