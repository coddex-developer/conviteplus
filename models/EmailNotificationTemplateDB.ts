import mongoose from "mongoose";

const EmailTemplateSubSchema = new mongoose.Schema(
  {
    subject: { type: String, trim: true, default: "" },
    body: { type: String, trim: true, default: "" },
  },
  { _id: false },
);

const EmailNotificationTemplateSchema = new mongoose.Schema(
  {
    key: { type: String, unique: true, default: "primary" },
    confirmed: { type: EmailTemplateSubSchema, default: () => ({}) },
    maybe: { type: EmailTemplateSubSchema, default: () => ({}) },
    declined: { type: EmailTemplateSubSchema, default: () => ({}) },
  },
  { timestamps: true },
);

const EmailNotificationTemplateDB =
  mongoose.models.EmailNotificationTemplateDB ||
  mongoose.model(
    "EmailNotificationTemplateDB",
    EmailNotificationTemplateSchema,
  );

export default EmailNotificationTemplateDB;
