import mongoose from "mongoose";

const AdminSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "primary" },
    brandLogoUrl: { type: String, trim: true, default: "" },
    brandLogoFullUrl: { type: String, default: "" },
    brandLogoIconUrl: { type: String, default: "" },
    brandLogoEmailUrl: { type: String, default: "" },
    brandPresentation: { type: mongoose.Schema.Types.Mixed, default: null },
    displayName: { type: String, trim: true, default: "" },
    contactEmail: { type: String, trim: true, lowercase: true, default: "" },
    contactPhone: { type: String, trim: true, default: "" },
    googleOAuthRevisionId: { type: mongoose.Schema.Types.ObjectId, ref: "OAuthRevisionDB", default: null },
    googleLegacyUntil: { type: Date, default: null },
    googleOAuthEnabled: { type: Boolean, default: false },
    googleClientId: { type: String, trim: true, default: "" },
    googleClientSecretEncrypted: { type: String, select: false },
    publicAppUrl: { type: String, trim: true, default: "" },
    mercadoPagoTestMode: { type: Boolean, default: false },
    cloudinaryCloudName: { type: String, trim: true, default: "" },
    cloudinaryApiKey: { type: String, trim: true, default: "" },
    cloudinaryApiSecretEncrypted: { type: String, select: false },
    smtpFromEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "coddexdeveloper@conviteplus.online",
    },
    smtpFromName: { type: String, trim: true, default: "ConvitePlus" },
    smtpHost: { type: String, trim: true, default: "" },
    smtpPort: { type: Number, min: 1, max: 65535, default: 465 },
    smtpEncryption: {
      type: String,
      enum: ["ssl", "starttls"],
      default: "ssl",
    },
    smtpUsername: { type: String, trim: true, default: "" },
    smtpPasswordEncrypted: { type: String, select: false },
    smtpTestedAt: { type: Date, default: null },
    publicationCreditCost: { type: Number, min: 1, max: 100, default: 1 },
    emailNotificationsEnabled: { type: Boolean, default: false },
    emailConfirmedReminderDays: { type: Number, min: 0, max: 365, default: 1 },
    emailMaybeReminderDays: { type: Number, min: 0, max: 365, default: 3 },
    emailMaybeFinalReminderDays: { type: Number, min: 0, max: 365, default: 1 },
  },
  { timestamps: true },
);

const cachedModel = mongoose.models.AdminSettingsDB;
if (cachedModel && (
  !cachedModel.schema.path("mercadoPagoTestMode") ||
  !cachedModel.schema.path("publicationCreditCost") ||
  !cachedModel.schema.path("brandLogoUrl") || !cachedModel.schema.path("brandPresentation")
)) {
  mongoose.deleteModel("AdminSettingsDB");
}

const AdminSettingsDB =
  mongoose.models.AdminSettingsDB ||
  mongoose.model("AdminSettingsDB", AdminSettingsSchema);

export default AdminSettingsDB;
