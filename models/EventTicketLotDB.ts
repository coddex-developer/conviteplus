import mongoose from "mongoose";
const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, maxlength: 10000 },
  descriptionRich: { type: mongoose.Schema.Types.Mixed },
  priceCents: { type: Number, required: true, min: 0, max: 99999999, validate: Number.isSafeInteger },
  capacity: { type: Number, required: true, min: 1, max: 100000, validate: Number.isSafeInteger },
  maxPerBuyer:{type:Number,default:10,min:1,max:10,validate:Number.isSafeInteger},
  startsAt: { type: Date, required: true },
  endsAt: { type: Date, required: true },
  entryClosesAt: { type: Date, default: null },
  predecessorLotId: { type: mongoose.Schema.Types.ObjectId, default: null, immutable: true },
  allocated: { type: Number, min: 0, default: 0, validate: Number.isSafeInteger },
  status: { type: String, enum: ["draft", "active", "closed"], default: "draft", required: true },
}, { timestamps: true });
schema.index({ organizationId: 1, eventId: 1, createdAt: -1 });
export default mongoose.models.EventTicketLotDB || mongoose.model("EventTicketLotDB", schema);
