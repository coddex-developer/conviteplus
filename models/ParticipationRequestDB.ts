import mongoose from "mongoose";

const ParticipationRequestSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventDB",
      required: true,
      index: true,
    },
    phone: { type: String, required: true, index: true },
    guestName: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      required: true,
    },
  },
  { timestamps: true },
);

ParticipationRequestSchema.index({ eventId: 1, phone: 1 }, { unique: true });

const ParticipationRequestDB =
  mongoose.models.ParticipationRequestDB ||
  mongoose.model("ParticipationRequestDB", ParticipationRequestSchema);

export default ParticipationRequestDB;
