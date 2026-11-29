import mongoose from "mongoose";

const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  enabled: { type: Boolean, required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "UserDB", required: true },
  reason: { type: String, required: true, maxlength: 300 },
}, { timestamps: true });

export default mongoose.models.FeatureFlagDB || mongoose.model("FeatureFlagDB", schema);
