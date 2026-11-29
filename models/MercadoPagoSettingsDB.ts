import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  mode: { type: String, enum: ["test", "production"], unique: true, required: true },
  tokenEncrypted: { type: String, required: true, select: false },
  webhookSecretEncrypted: { type: String, required: true, select: false },
  collectorId: { type: String, required: true },
  testSeller: { type: Boolean, default: false },
  checkedAt: { type: Date, required: true },
  firstSignedWebhookAt: { type: Date, default: null },
}, { timestamps: true });

type MercadoPagoSettings = InferSchemaType<typeof schema>;
const MercadoPagoSettingsDB = (mongoose.models.MercadoPagoSettingsDB as Model<MercadoPagoSettings> | undefined)
  ?? mongoose.model<MercadoPagoSettings>("MercadoPagoSettingsDB", schema);
export default MercadoPagoSettingsDB;
