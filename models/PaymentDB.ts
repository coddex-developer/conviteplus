
import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  reference: { type: String, required: true },
  amountCents: { type: Number, required: true },
  receivedAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ organizationId: 1, reference: 1 }, { unique: true });
schema.index({ organizationId: 1, _id: -1 });

type Payment = InferSchemaType<typeof schema>;
const PaymentDB = (mongoose.models.PaymentDB as Model<Payment> | undefined) ?? mongoose.model<Payment>("PaymentDB", schema);
export default PaymentDB;
