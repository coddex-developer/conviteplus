import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    privacyGuard: { type: Number, default: 0 },
    role: { type: String, enum: ["admin", "organizer"], required: true },
    login: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, maxlength: 11 },
    marketingOptOutAt: { type: Date, default: null },
    marketingLastAttemptAt: { type: Date, default: null },
    active: { type: Boolean, default: true, required: true },
    emailVerifiedAt: { type: Date, default: null },
    googleSub: { type: String, select: false },
    googleName: { type: String, trim: true, maxlength: 100 },
    googlePicture: { type: String, maxlength: 2048 },
    profilePicture: { type: String, maxlength: 2048 },
    profilePictureUpdatedAt: { type: Date },
  },
  { timestamps: true },
);

schema.index({ role: 1, login: 1 }, { unique: true });
schema.index({ googleSub: 1 }, { unique: true, sparse: true });

if (mongoose.models.UserDB && (!mongoose.models.UserDB.schema.path("marketingOptOutAt") || !mongoose.models.UserDB.schema.path("privacyGuard"))) mongoose.deleteModel("UserDB");
const UserDB = mongoose.models.UserDB || mongoose.model("UserDB", schema);
export default UserDB;
