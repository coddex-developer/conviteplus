import mongoose from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "EventDB", required: true },
  number: { type: Number, required: true, min: 1 },
  action: { type: String, required: true, enum: ["draft", "publish", "restore"] },
  design: { type: mongoose.Schema.Types.Mixed, required: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: "UserDB", required: true },
}, { timestamps: true });

schema.index({ eventId: 1, number: -1 }, { unique: true });

export default mongoose.models.InvitationRevisionDB || mongoose.model("InvitationRevisionDB", schema);
