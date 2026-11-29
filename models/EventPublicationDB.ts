import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  chargeId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  kind: { type: String, enum: ["package", "monthly"], required: true },
  peoplePerEvent: { type: Number, required: true },
  mode: { type: String, enum: ["test", "production"], default: "production" },
  subscriptionId: { type: mongoose.Schema.Types.ObjectId, default: null },
  creditChargeId: { type: mongoose.Schema.Types.ObjectId, default: null },
  status: { type: String, enum: ["active", "suspended", "expired", "revoked"], default: "active" },
  activatedAt: { type: Date, default: () => new Date() },
  validUntil: { type: Date, default: null },
  suspendedAt: { type: Date, default: null },
  suspendedReason: { type: String, default: null },
}, { timestamps: true });
schema.index({ organizationId: 1, kind: 1, status: 1 });
schema.index({ organizationId: 1, creditChargeId: 1 });
schema.index({ organizationId: 1, subscriptionId: 1 });

type EventPublication = InferSchemaType<typeof schema>;
const EventPublicationDB = (mongoose.models.EventPublicationDB as Model<EventPublication> | undefined)
  ?? mongoose.model<EventPublication>("EventPublicationDB", schema);
export default EventPublicationDB;
