
import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  planId: { type: mongoose.Schema.Types.ObjectId, required: true },
  planName: { type: String, required: true },
  priceCents: { type: Number, required: true },
  maxActiveEvents: { type: Number, required: true },
  startedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });

type Subscription = InferSchemaType<typeof schema>;
const SubscriptionDB = (mongoose.models.SubscriptionDB as Model<Subscription> | undefined)
  ?? mongoose.model<Subscription>("SubscriptionDB", schema);
export default SubscriptionDB;
