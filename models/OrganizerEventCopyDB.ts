import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  sourceEventId: { type: mongoose.Schema.Types.ObjectId, required: true },
  actorId: { type: mongoose.Schema.Types.ObjectId, required: true },
  nonce: { type: String, required: true },
  fingerprint: { type: String, required: true },
  copiedEventId: { type: mongoose.Schema.Types.ObjectId, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ organizationId: 1, sourceEventId: 1, nonce: 1 }, { unique: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
type Receipt = InferSchemaType<typeof schema>;
export default (mongoose.models.OrganizerEventCopyDB as Model<Receipt> | undefined) ?? mongoose.model<Receipt>("OrganizerEventCopyDB", schema);
