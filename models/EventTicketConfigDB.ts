import mongoose from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true, unique: true },
  capacity: { type: Number, required: true, min: 1, max: 100000, validate: Number.isSafeInteger },
  allocated: { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger },
  enabled: { type: Boolean, default: false },
  registrationClosesAt: { type: Date, required: true },
}, { timestamps: true });

export default mongoose.models.EventTicketConfigDB || mongoose.model("EventTicketConfigDB", schema);
