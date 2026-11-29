import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  ticketId: { type: mongoose.Schema.Types.ObjectId, required: true },
  senderRole: { type: String, enum: ["admin", "guest", "organizer"], required: true },
  requestId: { type: String, required: true },
  text: { type: String, required: true, maxlength: 4000 },
  sentAt: { type: Date, required: true },
});
schema.index({ ticketId: 1, sentAt: -1, _id: -1 });
schema.index({ ticketId: 1, senderRole: 1, requestId: 1 }, { unique: true });

type SupportMessage = InferSchemaType<typeof schema>;
export default (mongoose.models.SupportMessageDB as Model<SupportMessage> | undefined)
  ?? mongoose.model<SupportMessage>("SupportMessageDB", schema);
