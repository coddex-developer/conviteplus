import mongoose from "mongoose";

const ParticipationRequestSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventDB",
      required: true,
      index: true,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GuestAccountDB",
      default: null,
      index: true,
    },
    phone: { type: String, default: null, index: true },
    guestName: { type: String, trim: true, default: "" },
    // A rejected request may be submitted again without creating a new record.
    requestedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      required: true,
    },
    hiddenByGuest: { type: Boolean, default: false },
    adminReadAt: { type: Date, default: null },
    guestReadAt: { type: Date, default: null },
    adminDismissedAt: { type: Date, default: null },
    guestDismissedAt: { type: Date, default: null },
  },
  { timestamps: true, autoIndex: false },
);

ParticipationRequestSchema.index(
  { eventId: 1, phone: 1 },
  { name: "event_phone_present", unique: true, partialFilterExpression: { phone: { $type: "string" } } },
);
ParticipationRequestSchema.index(
  { eventId: 1, accountId: 1 },
  { name: "event_account_present", unique: true, partialFilterExpression: { accountId: { $type: "objectId" } } },
);

ParticipationRequestSchema.index({ accountId: 1, updatedAt: -1, _id: -1 }, { name: "account_updatedAt_cursor" });

const cachedModel = mongoose.models.ParticipationRequestDB;
if (cachedModel && !cachedModel.schema.path("accountId")) {
  mongoose.deleteModel("ParticipationRequestDB");
}
if (
  cachedModel &&
  (!cachedModel.schema.path("hiddenByGuest") || !cachedModel.schema.path("adminReadAt") ||
    !cachedModel.schema.path("guestReadAt") ||
    !cachedModel.schema.path("requestedAt") ||
    !cachedModel.schema.path("adminDismissedAt") ||
    !cachedModel.schema.path("guestDismissedAt"))
) {
  mongoose.deleteModel("ParticipationRequestDB");
}

const ParticipationRequestDB =
  mongoose.models.ParticipationRequestDB ||
  mongoose.model("ParticipationRequestDB", ParticipationRequestSchema);

export default ParticipationRequestDB;
