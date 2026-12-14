import mongoose from "mongoose";

const RSVPChangeNotificationSchema = new mongoose.Schema(
  {
    accountId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventDB",
      required: true,
      index: true,
    },
    guestName: { type: String, required: true },
    phone: { type: String, default: "" },
    changes: [
      {
        _id: false,
        field: {
          type: String,
          enum: ["name", "phone", "status", "companionCount", "childCompanionCount", "giftReserved", "giftReleased", "accountLinked"],
          required: true,
        },
        from: { type: mongoose.Schema.Types.Mixed, required: true },
        to: { type: mongoose.Schema.Types.Mixed, required: true },
      },
    ],
    organizerReadAt: { type: Date, default: null },
    readAt: { type: Date, default: null },
    dismissedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const cachedModel = mongoose.models.RSVPChangeNotificationDB;
const cachedChangeField = cachedModel?.schema.path("changes.0.field");
if (
  cachedModel &&
  (!cachedModel.schema.path("accountId") || !cachedModel.schema.path("dismissedAt") || !cachedModel.schema.path("organizerReadAt") ||
    !cachedChangeField ||
    !("enumValues" in cachedChangeField) ||
    !Array.isArray(cachedChangeField.enumValues) ||
    !cachedChangeField.enumValues.includes("accountLinked"))
) {
  mongoose.deleteModel("RSVPChangeNotificationDB");
}

RSVPChangeNotificationSchema.index({ createdAt: -1 });

const RSVPChangeNotificationDB =
  mongoose.models.RSVPChangeNotificationDB ||
  mongoose.model("RSVPChangeNotificationDB", RSVPChangeNotificationSchema);

export default RSVPChangeNotificationDB;
