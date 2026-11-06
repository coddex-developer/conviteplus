import mongoose from "mongoose";

const RSVPDBModelSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventDB",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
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
  },
  {
    timestamps: true,
  },
);

RSVPDBModelSchema.index({ eventId: 1, phone: 1 }, { unique: true });

const RSVPDB =
  mongoose.models.RSVPDB || mongoose.model("RSVPDB", RSVPDBModelSchema);

export default RSVPDB;
