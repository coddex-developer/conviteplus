import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  checkoutId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  mode: { type: String, enum: ["test", "production"], required: true },
  providerPaymentId: { type: String, required: true },
  status: { type: String, required: true },
  providerUpdatedAt: { type: Date, required: true },
  paidAt: { type: Date },
  validUntil: { type: Date },
  creditValidityDays: { type: Number, default: null },
  publicationPeriodDays: { type: Number, default: 30 },
  packageCreditGrant: { type: Number, default: 0, required: true },
  packageCreditConsumed: { type: Number, default: 0, required: true },
  monthlyEventLimit: { type: Number, default: 0 },
  peoplePerEvent: { type: Number, default: 0, required: true },
  paymentState: { type: String, default: "pending" },
  refundedAmountCents: { type: Number, default: 0, required: true },
  paymentMethod: { type: String, default: null },
  disputeStatus: { type: String, default: null },
  receiptStatus: { type: String, enum: ["pending", "processing", "sent", "failed", "unknown", "skipped"], default: null },
  receiptAttempts: { type: Number, default: 0 },
  receiptAttemptedAt: { type: Date, default: null },
  receiptSentAt: { type: Date, default: null },
  receiptError: { type: String, default: "" },
  autoPublishAttempted: { type: Boolean, default: false },
  autoPublishedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ mode: 1, providerPaymentId: 1 }, { unique: true });
schema.index({ organizationId: 1, mode: 1, validUntil: -1 });

schema.index({ receiptStatus: 1, receiptAttemptedAt: 1 });

type CheckoutCharge = InferSchemaType<typeof schema>;
const CheckoutChargeDB = (mongoose.models.CheckoutChargeDB as Model<CheckoutCharge> | undefined)
  ?? mongoose.model<CheckoutCharge>("CheckoutChargeDB", schema);
export default CheckoutChargeDB;
