import mongoose from "mongoose";

const schema = new mongoose.Schema({
  cloudName: { type: String, required: true },
  publicId: { type: String, required: true },
  url: { type: String, required: true },
  ownerType: { type: String, enum: ["organization", "admin"], required: true },
  ownerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  kind: { type: String, enum: ["cover", "rich-text"], required: true },
  bytes: { type: Number, required: true },
  state: { type: String, enum: ["active", "deleting", "deleted"], default: "active", required: true },
  eventIds: [{ type: mongoose.Schema.Types.ObjectId }],
}, { timestamps: true });
schema.index({ cloudName: 1, publicId: 1 }, { unique: true });
schema.index({ ownerType: 1, ownerId: 1, state: 1 });
export default mongoose.models.ManagedImageDB || mongoose.model("ManagedImageDB", schema);
