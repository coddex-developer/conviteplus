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
  packageCreditGrant: { type: Number, default: 0, required: true },
  monthlyEventLimit: { type: Number, default: 0, required: true },
  peoplePerEvent: { type: Number, default: 0, required: true },
}, { timestamps: true });
schema.index({ mode: 1, providerPaymentId: 1 }, { unique: true });
schema.index({ organizationId: 1, mode: 1, validUntil: -1 });

type CheckoutCharge = InferSchemaType<typeof schema>;
const CheckoutChargeDB = (mongoose.models.CheckoutChargeDB as Model<CheckoutCharge> | undefined)
  ?? mongoose.model<CheckoutCharge>("CheckoutChargeDB", schema);
export default CheckoutChargeDB;
