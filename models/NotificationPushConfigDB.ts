import mongoose from "mongoose";

const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  publicKey: { type: String, required: true },
  privateKeyEncrypted: { type: String, required: true, select: false },
  subject: { type: String, required: true },
}, { timestamps: true });

export default mongoose.models.NotificationPushConfigDB || mongoose.model("NotificationPushConfigDB", schema);
