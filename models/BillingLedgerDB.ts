import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  kind: {
    type: String,
    enum: [
      "charge_approved",
      "charge_refunded",
      "charge_disputed",
      "duplicate_payment",
      "subscription_renewed",
      "subscription_cancelled",
      "credit_consumed",
      "credit_released",
      "publication_activated",
      "publication_suspended",
      "manual_grant",
      "manual_revocation",
    ],
    required: true,
  },
  mode: { type: String, enum: ["test", "production"], required: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, default: null },
  orderId: { type: mongoose.Schema.Types.ObjectId, default: null },
  chargeId: { type: mongoose.Schema.Types.ObjectId, default: null },
  subscriptionId: { type: mongoose.Schema.Types.ObjectId, default: null },
  providerPaymentId: { type: String, default: null },
  amountCents: { type: Number, default: 0 },
  currency: { type: String, enum: ["BRL"], default: "BRL" },
  state: { type: String, default: null },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  organizerReadAt: { type: Date, default: null },
  actorId: { type: mongoose.Schema.Types.ObjectId, default: null },
  actorRole: { type: String, enum: ["system", "admin", "organizer"], default: "system" },
}, { timestamps: true });

schema.index({ organizationId: 1, createdAt: -1 });
schema.index({ organizationId: 1, kind: 1, organizerReadAt: 1, createdAt: -1 });
schema.index({ providerPaymentId: 1, kind: 1 });
schema.index({ mode: 1, kind: 1, createdAt: 1, _id: 1 });

type BillingLedger = InferSchemaType<typeof schema>;
const BillingLedgerDB = (mongoose.models.BillingLedgerDB as Model<BillingLedger> | undefined)
  ?? mongoose.model<BillingLedger>("BillingLedgerDB", schema);

export default BillingLedgerDB;
