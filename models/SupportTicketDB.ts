
import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  requesterRole: { type: String, enum: ["guest", "organizer"], required: true },
  requesterId: { type: mongoose.Schema.Types.ObjectId, required: true },
  requesterName: { type: String, trim: true, maxlength: 150 },
  organizationId: { type: mongoose.Schema.Types.ObjectId, default: null },
  subject: { type: String, required: true },
  message: { type: String, required: true },
  answer: { type: String, default: "" },
  status: { type: String, enum: ["open", "answered", "resolved"], default: "open", required: true },
  chatExpiresAt: { type: Date, default: null },
  lastActivityAt: { type: Date },
  lastRequesterMessageAt: { type: Date },
  lastAdminMessageAt: { type: Date },
  adminUnread: { type: Boolean, default: false },
  requesterUnread: { type: Boolean, default: false },
}, { timestamps: true });
schema.index({ requesterRole: 1, requesterId: 1, organizationId: 1, updatedAt: -1, _id: -1 });
schema.index({ status: 1, updatedAt: -1, _id: -1 });
schema.index({ updatedAt: -1, _id: -1 });
schema.index({ adminUnread: 1, lastRequesterMessageAt: -1 });
schema.index({ requesterRole: 1, requesterId: 1, organizationId: 1, requesterUnread: 1, lastAdminMessageAt: -1 });

export type SupportTicket = InferSchemaType<typeof schema>;
const SupportTicketDB = (mongoose.models.SupportTicketDB as Model<SupportTicket> | undefined)
  ?? mongoose.model<SupportTicket>("SupportTicketDB", schema);
export default SupportTicketDB;
