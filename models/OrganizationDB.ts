import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    eventQuotaGuard: { type: Number, default: 0 },
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

const OrganizationDB = mongoose.models.OrganizationDB || mongoose.model("OrganizationDB", schema);
export default OrganizationDB;
