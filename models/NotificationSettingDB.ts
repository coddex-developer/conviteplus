import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  type: { type: String, required: true, maxlength: 60 },
  enabled: { type: Boolean },
  delayMinutes: { type: Number, min: 0, max: 60 * 24 * 90 },
}, { timestamps: true });
schema.index({ type: 1 }, { unique: true });

export type NotificationSetting = InferSchemaType<typeof schema>;
const NotificationSettingDB = (mongoose.models.NotificationSettingDB as Model<NotificationSetting> | undefined)
  ?? mongoose.model<NotificationSetting>("NotificationSettingDB", schema);
export default NotificationSettingDB;
