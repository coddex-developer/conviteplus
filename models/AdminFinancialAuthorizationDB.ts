import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true, select: false },
  subjectId: { type: mongoose.Schema.Types.ObjectId, required: true },
  sessionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  credentialVersion: { type: String, required: true, select: false },
  mfaVersion: { type: String, required: true, select: false },
  operationHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  consumedAt: { type: Date, default: null },
}, { timestamps: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
schema.index({ subjectId: 1, sessionId: 1 });
type Authorization = InferSchemaType<typeof schema>;
export default (mongoose.models.AdminFinancialAuthorizationDB as Model<Authorization> | undefined)
  ?? mongoose.model<Authorization>("AdminFinancialAuthorizationDB", schema);
