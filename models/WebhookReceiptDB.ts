import mongoose, { type InferSchemaType, type Model } from "mongoose";
const schema = new mongoose.Schema({
  _id: { type: String, match: /^[a-f0-9]{64}$/ },
  state: { type: String, enum: ["processing", "processed", "failed"], required: true },
  owner: { type: String, required: true },
  leaseUntil: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
type Receipt = InferSchemaType<typeof schema>;
export default (mongoose.models.WebhookReceiptDB as Model<Receipt> | undefined) ?? mongoose.model<Receipt>("WebhookReceiptDB", schema);
