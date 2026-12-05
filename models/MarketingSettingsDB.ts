import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: "primary" },
  googleEnabled: { type: Boolean, default: false },
  googleAdsId: { type: String, default: "" },
  metaEnabled: { type: Boolean, default: false },
  metaPixelId: { type: String, default: "" },
  trackInviteClick: { type: Boolean, default: true },
}, { timestamps: true });

type Settings = InferSchemaType<typeof schema>;
export default (mongoose.models.MarketingSettingsDB as Model<Settings> | undefined) ?? mongoose.model<Settings>("MarketingSettingsDB", schema);
