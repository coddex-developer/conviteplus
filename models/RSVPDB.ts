import mongoose from "mongoose";

const RSVPDBModelSchema = new mongoose.Schema(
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
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "maybe", "declined"],
      required: true,
    },
    companionCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    childCompanionCount: { type: Number, min: 0, default: 0 },
    hiddenByGuest: { type: Boolean, default: false },
    checkedInAt: { type: Date, default: null },
    assistedChannel: { type: String, enum: ["phone", "whatsapp", "person", "other"], default: null },
    assistedAt: { type: Date, default: null },
    assistedNote: { type: String, trim: true, maxlength: 300, default: "" },
    guestResponseAt: { type: Date, default: null },
    guestResponseReadAt: { type: Date, default: null },
    guestResponseDismissedAt: { type: Date, default: null },
    answers: {
      type: Map,
      of: String,
      default: {},
    },
  },
  {
    timestamps: true,
    autoIndex: false,
  },
);

RSVPDBModelSchema.index(
  { eventId: 1, phone: 1 },
  { name: "event_phone_present", unique: true, partialFilterExpression: { phone: { $type: "string" } } },
);
RSVPDBModelSchema.index(
  { eventId: 1, accountId: 1 },
  { name: "event_account_present", unique: true, partialFilterExpression: { accountId: { $type: "objectId" } } },
);

RSVPDBModelSchema.index({ accountId: 1, createdAt: -1, _id: -1 }, { name: "account_createdAt_cursor" });

const cachedModel = mongoose.models.RSVPDB;
if (cachedModel && (!cachedModel.schema.path("accountId") || !cachedModel.schema.path("answers") || !cachedModel.schema.path("childCompanionCount") || !cachedModel.schema.path("guestResponseAt") || !cachedModel.schema.path("assistedChannel") || !cachedModel.schema.path("hiddenByGuest") || !cachedModel.schema.path("checkedInAt"))) {
  mongoose.deleteModel("RSVPDB");
}

const RSVPDB =
  mongoose.models.RSVPDB || mongoose.model("RSVPDB", RSVPDBModelSchema);

export default RSVPDB;

