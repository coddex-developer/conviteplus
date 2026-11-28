import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    role: { type: String, enum: ["admin", "organizer"], required: true },
    login: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    active: { type: Boolean, default: true, required: true },
    emailVerifiedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

schema.index({ role: 1, login: 1 }, { unique: true });

const UserDB = mongoose.models.UserDB || mongoose.model("UserDB", schema);
export default UserDB;
