import mongoose, { type InferSchemaType, type Model } from "mongoose";
const schema = new mongoose.Schema({
  _id: { type: String, match: /^[a-f0-9]{64}$/ },
  userId: { type: mongoose.Schema.Types.ObjectId, default: null },
  url: { type: String, maxlength: 2048, default: "" },
  state: { type: String, enum: ["queued", "processing", "done"], default: "queued" },
  claimToken: { type: String, default: null },
  leaseUntil: { type: Date, default: null },
  nextAttemptAt: { type: Date, default: Date.now },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ state: 1, nextAttemptAt: 1 });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
type Deletion = InferSchemaType<typeof schema>;
export default (mongoose.models.PrivacyAssetDeletionDB as Model<Deletion> | undefined) ?? mongoose.model<Deletion>("PrivacyAssetDeletionDB", schema);
