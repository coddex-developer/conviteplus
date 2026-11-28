
import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  name: { type: String, required: true },
  description: { type: String, default: "" },
  priceCents: { type: Number, required: true },
  periodDays: { type: Number, required: true },
  maxActiveEvents: { type: Number, required: true },
  available: { type: Boolean, default: true, required: true },
}, { timestamps: true });

type Plan = InferSchemaType<typeof schema>;
const PlanDB = (mongoose.models.PlanDB as Model<Plan> | undefined) ?? mongoose.model<Plan>("PlanDB", schema);
export default PlanDB;
