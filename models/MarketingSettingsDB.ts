import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: "primary" },
  googleEnabled: { type: Boolean, default: false },
  googleAdsId: { type: String, default: "" },
  metaEnabled: { type: Boolean, default: false },
  metaPixelId: { type: String, default: "" },
  trackInviteClick: { type: Boolean, default: true },
  googleTrackInviteClick: { type: Boolean, default: true },
  metaTrackInviteClick: { type: Boolean, default: true },
  googleVerifiedAt: { type: Date, default: null },
  metaVerifiedAt: { type: Date, default: null },
  googleTestStartedAt: { type: Date, default: null },
  metaTestStartedAt: { type: Date, default: null },
}, { timestamps: true });

type Settings = InferSchemaType<typeof schema>;
export default (mongoose.models.MarketingSettingsDB as Model<Settings> | undefined) ?? mongoose.model<Settings>("MarketingSettingsDB", schema);
