import mongoose from "mongoose";

const GuestAccountSchema = new mongoose.Schema(
  {
    phone: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    name: {
      type: String,
      trim: true,
      default: "",
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      sparse: true,
      unique: true,
      default: undefined,
    },
    googleSub: {
      type: String,
      sparse: true,
      unique: true,
      select: false,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

const GuestAccountDB =
  mongoose.models.GuestAccountDB ||
  mongoose.model("GuestAccountDB", GuestAccountSchema);

export default GuestAccountDB;
