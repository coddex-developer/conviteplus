import mongoose from "mongoose";

const EventDBModelSchema = new mongoose.Schema(
  {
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

const cachedModel = mongoose.models.EventDB;
const cachedPolicyPath = cachedModel?.schema.path("companionPolicy");
const cachedPolicyEnumValues =
  cachedPolicyPath && "enumValues" in cachedPolicyPath
    ? cachedPolicyPath.enumValues
    : undefined;
if (
  cachedModel &&
  (!cachedModel.schema.path("locationUrl") ||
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
