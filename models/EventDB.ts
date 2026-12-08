import mongoose from "mongoose";

const EventDBModelSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: "OrganizationDB", default: null },
    archivedAt: { type: Date, default: null },
    slug: { type: String },
    invitationVersion: { type: Number, default: 0 },
    invitationDraft: { type: mongoose.Schema.Types.Mixed },
    invitationPublished: { type: mongoose.Schema.Types.Mixed },
    billingGrant: {
      type: new mongoose.Schema({
        kind: { type: String, enum: ["package", "monthly"], required: true },
        chargeId: { type: mongoose.Schema.Types.ObjectId, required: true },
        peoplePerEvent: { type: Number, required: true },
        mode: { type: String, enum: ["test", "production"], default: "production" },
        status: { type: String, enum: ["active", "suspended", "expired", "revoked"], default: "active" },
        validUntil: { type: Date, default: null },
        subscriptionId: { type: mongoose.Schema.Types.ObjectId, default: null },
        creditChargeId: { type: mongoose.Schema.Types.ObjectId, default: null },
        activatedAt: { type: Date, default: null },
      }, { _id: false }),
      default: undefined,
    },
    ticketingMode: { type: Boolean, default: false },
    ticketDescription: { type: String, maxlength: 10000 },
    ticketDescriptionRich: { type: mongoose.Schema.Types.Mixed },
    ticketCategory: { type: String, maxlength: 80 },
    ticketAgeRating: { type: String, maxlength: 40 },
    ticketEndsAt: { type: String, default: null },
    guestQuotaGuard: { type: Number, default: 0 },
    localCoverPending: { type: Boolean, default: false },
    image: {
      type: String,
      required: true,
    },

    eventName: {
      type: String,
      required: true,
    },

    dateOfEvent: {
      type: String,
      required: true,
    },

    timeOfEvent: {
      type: String,
      required: true,
    },

    addressOfEvent: {
      type: String,
      required: true,
    },

    city: {
      type: String,
      required: true,
    },

    state: {
      type: String,
      required: true,
    },

    locationUrl: {
      type: String,
      trim: true,
      default: "",
    },

    companionPolicy: {
      type: String,
      enum: ["family", "anyone", "custom", "none"],
      default: "anyone",
    },

    companionNotice: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    guests: {
      type: [String],
      default: [],
    },

    allowCompanions: {
      type: Boolean,
      default: false,
    },

    maxCompanionsPerGuest: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },

    allowRsvpChanges: {
      type: Boolean,
      default: true,
    },

    allowOpenList: {
      type: Boolean,
      default: true,
    },

    published: {
      type: Boolean,
      default: true,
    },

    rsvpDeadline: {
      type: Date,
      default: null,
    },

    emailNotificationsEnabled: {
      type: Boolean,
      default: true,
    },

    emailTemplatesCustom: {
      type: Boolean,
      default: false,
    },

    emailTemplates: {
      confirmed: {
        subject: { type: String, trim: true, default: "" },
        body: { type: String, trim: true, default: "" },
      },
      maybe: {
        subject: { type: String, trim: true, default: "" },
        body: { type: String, trim: true, default: "" },
      },
      declined: {
        subject: { type: String, trim: true, default: "" },
        body: { type: String, trim: true, default: "" },
      },
    },

    emailConfirmedReminderDays: {
      type: Number,
      min: 0,
      max: 365,
      default: 1,
    },

    emailMaybeReminderDays: {
      type: Number,
      min: 0,
      max: 365,
      default: 3,
    },

    emailMaybeFinalReminderDays: {
      type: Number,
      min: 0,
      max: 365,
      default: 1,
    },
  },
  {
    timestamps: true,
  },
);

EventDBModelSchema.index({ organizationId: 1, _id: -1 });
EventDBModelSchema.index({ slug: 1 }, { unique: true, sparse: true });

const cachedModel = mongoose.models.EventDB;
const cachedPolicyPath = cachedModel?.schema.path("companionPolicy");
const cachedPolicyEnumValues =
  cachedPolicyPath && "enumValues" in cachedPolicyPath
    ? cachedPolicyPath.enumValues
    : undefined;
if (
  cachedModel &&
  (!cachedModel.schema.path("organizationId") ||
    !cachedModel.schema.path("archivedAt") ||
    !cachedModel.schema.path("slug") ||
    !cachedModel.schema.path("invitationVersion") ||
    !cachedModel.schema.path("localCoverPending") ||
    !cachedModel.schema.path("billingGrant") ||
    !cachedModel.schema.path("ticketingMode") ||
    !cachedModel.schema.path("ticketDescription") ||
    !cachedModel.schema.path("ticketDescriptionRich") ||
    !cachedModel.schema.path("ticketEndsAt") ||
    !cachedModel.schema.path("locationUrl") ||
    !cachedPolicyPath ||
    !Array.isArray(cachedPolicyEnumValues) ||
    !cachedPolicyEnumValues.includes("none") ||
    !cachedModel.schema.path("companionNotice") ||
    !cachedModel.schema.path("published") ||
    !cachedModel.schema.path("emailNotificationsEnabled") ||
    !cachedModel.schema.path("emailTemplatesCustom") ||
    !cachedModel.schema.path("emailTemplates") ||
    !cachedModel.schema.path("emailConfirmedReminderDays"))
) {
  mongoose.deleteModel("EventDB");
}

const EventDB =
  mongoose.models.EventDB || mongoose.model("EventDB", EventDBModelSchema);

export default EventDB;
