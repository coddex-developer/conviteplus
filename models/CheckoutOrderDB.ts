import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  buyerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  planId: { type: mongoose.Schema.Types.ObjectId, required: true },
  nonce: { type: String, required: true },
  mode: { type: String, enum: ["test", "production"], required: true },
  kind: { type: String, enum: ["monthly", "package"], required: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
  purchaseContext: { type: String, enum: ["publication", "subscription", "credits", "renewal", "upgrade"], default: "subscription" },
  intendedAction: { type: String, enum: ["publish", "contract", "renew", "upgrade"], default: "contract" },
  autoPublishRequested: { type: Boolean, default: false },
  checkoutExpiresAt: { type: Date },
  checkoutReturnTokenHash: { type: String, select: false },
  checkoutReturnTokenExpiresAt: { type: Date },
  checkoutReturnTokenUsedAt: { type: Date, default: null },
  paymentState: { type: String, enum: [
    "checkout_created", "awaiting_payment", "processing", "approved", "rejected", "canceled",
    "expired", "refunded", "partially_refunded", "disputed", "in_mediation", "reconciliation_required",
  ], default: "checkout_created" },
  planName: { type: String, required: true },
  amountCents: { type: Number, required: true },
  currency: { type: String, enum: ["BRL"], default: "BRL" },
  periodDays: { type: Number, required: true },
  creditValidityDays: { type: Number, default: null },
  publicationPeriodDays: { type: Number, default: 30 },
  eventLimit: { type: Number, default: null, min: 1 },
  peoplePerEvent: { type: Number, required: true },
  collectorId: { type: String, required: true },
  payerEmail: { type: String, trim: true, lowercase: true },
  checkoutUrl: { type: String },
  providerResourceId: { type: String },
  checkoutState: { type: String, enum: ["opening", "ready", "uncertain"], required: true },
  providerSubscriptionState: { type: String },
  providerSubscriptionUpdatedAt: { type: Date },
  packagePaidBy: { type: String },
  lastReconciliationAt: { type: Date },
  monthlySlot: { type: Boolean },
  checkoutSlot: { type: Boolean },
  // Local abandonment of an unissued checkout is not remote payment cancellation.
  supersededAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ organizationId: 1, nonce: 1 }, { unique: true });
schema.index({ organizationId: 1, _id: -1 });
schema.index({ mode: 1, providerResourceId: 1 });
schema.index({ organizationId: 1, mode: 1, monthlySlot: 1 }, { unique: true, partialFilterExpression: { monthlySlot: true } });

schema.index({ organizationId: 1, mode: 1, checkoutSlot: 1 }, { unique: true, partialFilterExpression: { checkoutSlot: true } });

export type CheckoutOrder = InferSchemaType<typeof schema>;
const cachedModel = mongoose.models.CheckoutOrderDB as Model<CheckoutOrder> | undefined;
if (cachedModel && (!cachedModel.schema.path("checkoutReturnTokenHash") || !cachedModel.schema.path("checkoutSlot") || !cachedModel.schema.path("supersededAt"))) {
  mongoose.deleteModel("CheckoutOrderDB");
}
const CheckoutOrderDB = (mongoose.models.CheckoutOrderDB as Model<CheckoutOrder> | undefined)
  ?? mongoose.model<CheckoutOrder>("CheckoutOrderDB", schema);
export default CheckoutOrderDB;
