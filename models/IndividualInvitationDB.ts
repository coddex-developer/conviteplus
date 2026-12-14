import mongoose from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: "EventDB", required: true },
  guestId: { type: mongoose.Schema.Types.ObjectId, ref: "RSVPDB", required: true },
  email: { type: String, lowercase: true, trim: true, default: null, select: false },
  claimable: { type: Boolean, default: false },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  uses: { type: Number, required: true, default: 0 },
}, { timestamps: true });

schema.index({ eventId: 1, guestId: 1 }, { unique: true });

export default mongoose.models.IndividualInvitationDB || mongoose.model("IndividualInvitationDB", schema);
