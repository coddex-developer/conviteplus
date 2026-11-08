import mongoose from "mongoose";

const AdminSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "primary" },
    displayName: { type: String, trim: true, default: "" },
    contactEmail: { type: String, trim: true, lowercase: true, default: "" },
    contactPhone: { type: String, trim: true, default: "" },
    googleOAuthEnabled: { type: Boolean, default: false },
    googleClientId: { type: String, trim: true, default: "" },
    googleClientSecretEncrypted: { type: String, select: false },
    publicAppUrl: { type: String, trim: true, default: "" },
    cloudinaryCloudName: { type: String, trim: true, default: "" },
    cloudinaryApiKey: { type: String, trim: true, default: "" },
    cloudinaryApiSecretEncrypted: { type: String, select: false },
  },
  { timestamps: true },
);

const AdminSettingsDB =
  mongoose.models.AdminSettingsDB ||
  mongoose.model("AdminSettingsDB", AdminSettingsSchema);

export default AdminSettingsDB;
