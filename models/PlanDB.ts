
import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, default: "" },
  descriptionRich: { type: String, default: "" },
  priceCents: { type: Number, required: true },
  periodDays: { type: Number, required: true },
  creditValidityDays: { type: Number, default: null, min: 1, max: 3660 },
  publicationPeriodDays: { type: Number, default: 30, min: 1, max: 3660 },
  maxActiveEvents: { type: Number, default: null, min: 1 },
  purchaseKind: { type: String, enum: ["manual", "monthly", "package"], default: "manual" },
  peoplePerEvent: { type: Number, min: 1, max: 100000 },
  deletedAt: { type: Date, default: null },
  available: { type: Boolean, default: true, required: true },
}, { timestamps: true });

type Plan = InferSchemaType<typeof schema>;
const PlanDB = (mongoose.models.PlanDB as Model<Plan> | undefined) ?? mongoose.model<Plan>("PlanDB", schema);
export default PlanDB;
