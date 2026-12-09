import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  nonceHash: { type: String, required: true, unique: true },
  origin: { type: String, required: true },
  clientId: { type: String, required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
type GoogleOneTapChallenge = InferSchemaType<typeof schema>;
export default (mongoose.models.GoogleOneTapChallengeDB as Model<GoogleOneTapChallenge> | undefined)
  ?? mongoose.model<GoogleOneTapChallenge>("GoogleOneTapChallengeDB", schema);
