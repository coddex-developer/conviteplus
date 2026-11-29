import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  buyerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  planId: { type: mongoose.Schema.Types.ObjectId, required: true },
  nonce: { type: String, required: true },
  mode: { type: String, enum: ["test", "production"], required: true },
  kind: { type: String, enum: ["monthly", "package"], required: true },
  planName: { type: String, required: true },
  amountCents: { type: Number, required: true },
  periodDays: { type: Number, required: true },
  eventLimit: { type: Number, required: true },
  peoplePerEvent: { type: Number, required: true },
  collectorId: { type: String, required: true },
  checkoutUrl: { type: String },
  providerResourceId: { type: String },
  checkoutState: { type: String, enum: ["opening", "ready", "uncertain"], required: true },
  providerSubscriptionState: { type: String },
  providerSubscriptionUpdatedAt: { type: Date },
  packagePaidBy: { type: String },
  monthlySlot: { type: Boolean },
}, { timestamps: true });
schema.index({ organizationId: 1, nonce: 1 }, { unique: true });
schema.index({ organizationId: 1, _id: -1 });
schema.index({ mode: 1, providerResourceId: 1 });
schema.index({ organizationId: 1, mode: 1, monthlySlot: 1 }, { unique: true, partialFilterExpression: { monthlySlot: true } });

type CheckoutOrder = InferSchemaType<typeof schema>;
const CheckoutOrderDB = (mongoose.models.CheckoutOrderDB as Model<CheckoutOrder> | undefined)
  ?? mongoose.model<CheckoutOrder>("CheckoutOrderDB", schema);
export default CheckoutOrderDB;
