
import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  planId: { type: mongoose.Schema.Types.ObjectId, required: true },
  planName: { type: String, required: true },
  priceCents: { type: Number, required: true },
  maxActiveEvents: { type: Number, default: null, min: 1 },
  peoplePerEvent: { type: Number, min: 1, max: 100000, default: 100000 },
  startedAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  status: { type: String, enum: ["inactive", "pending", "active", "past_due", "cancellation_scheduled", "cancelled", "expired", "suspended"], default: "active" },
  providerSubscriptionId: { type: String, default: null },
  providerSubscriptionState: { type: String, default: null },
  cancellationScheduledAt: { type: Date, default: null },
  pastDueAt: { type: Date, default: null },
  nextChargeAt: { type: Date, default: null },
  suspendedReason: { type: String, default: null },
  pendingPlanId: { type: mongoose.Schema.Types.ObjectId, default: null },
  pendingPlanName: { type: String, default: null },
  pendingPriceCents: { type: Number, default: null },
  pendingMaxActiveEvents: { type: Number, default: null },
  pendingPeoplePerEvent: { type: Number, default: null },
  pendingChangeEffectiveAt: { type: Date, default: null },
}, { timestamps: true });

type Subscription = InferSchemaType<typeof schema>;
const SubscriptionDB = (mongoose.models.SubscriptionDB as Model<Subscription> | undefined)
  ?? mongoose.model<Subscription>("SubscriptionDB", schema);
export default SubscriptionDB;
