import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  stateHash: { type: String, required: true, unique: true },
  mode: { type: String, enum: ["test", "link", "organizer", "login"], required: true },
  nextPath: { type: String, required: true, maxlength: 2048 },
  verifierEncrypted: { type: String, required: true, select: false },
  linkSessionId: { type: String, maxlength: 24, default: "" },
  revision: { type: String, maxlength: 24, default: "" },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });

schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

type GoogleOAuthFlow = InferSchemaType<typeof schema>;
const GoogleOAuthFlowDB = (mongoose.models.GoogleOAuthFlowDB as Model<GoogleOAuthFlow> | undefined)
  ?? mongoose.model<GoogleOAuthFlow>("GoogleOAuthFlowDB", schema);
export default GoogleOAuthFlowDB;
