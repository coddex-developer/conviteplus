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

    rsvpDeadline: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

const EventDB =
  mongoose.models.EventDB || mongoose.model("EventDB", EventDBModelSchema);

export default EventDB;
