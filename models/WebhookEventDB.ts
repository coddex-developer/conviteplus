import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  mode: { type: String, enum: ["test", "production"], required: true },
  type: { type: String, required: true, maxlength: 60 },
  resourceId: { type: String, required: true, maxlength: 100 },
  requestId: { type: String, required: true, maxlength: 150 },
  attempts: { type: Number, default: 1, required: true },
  result: { type: String, enum: ["received", "processed", "failed"], default: "received", required: true },
  error: { type: String, maxlength: 200 },
  firstReceivedAt: { type: Date, default: Date.now, required: true },
  lastReceivedAt: { type: Date, default: Date.now, required: true },
});
schema.index({ mode: 1, requestId: 1, resourceId: 1 }, { unique: true });
schema.index({ lastReceivedAt: -1 });
// Retenção: só metadados de diagnóstico, sem corpo da notificação.
schema.index({ lastReceivedAt: 1 }, { expireAfterSeconds: 90 * 86_400 });

export type WebhookEvent = InferSchemaType<typeof schema>;
const WebhookEventDB = (mongoose.models.WebhookEventDB as Model<WebhookEvent> | undefined)
  ?? mongoose.model<WebhookEvent>("WebhookEventDB", schema);
export default WebhookEventDB;
