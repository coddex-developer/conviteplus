import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  design: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

schema.index({ organizationId: 1, name: 1 }, { unique: true });

type InvitationTemplate = InferSchemaType<typeof schema>;
const InvitationTemplateDB = (mongoose.models.InvitationTemplateDB as Model<InvitationTemplate> | undefined)
  ?? mongoose.model<InvitationTemplate>("InvitationTemplateDB", schema);

export default InvitationTemplateDB;
