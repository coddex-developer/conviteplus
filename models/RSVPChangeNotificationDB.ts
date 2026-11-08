import mongoose from "mongoose";

const RSVPChangeNotificationSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventDB",
      required: true,
      index: true,
    },
    guestName: { type: String, required: true },
    phone: { type: String, required: true },
    changes: [
      {
        _id: false,
        field: {
          type: String,
          enum: ["name", "phone", "companionCount"],
          required: true,
        },
        from: { type: mongoose.Schema.Types.Mixed, required: true },
        to: { type: mongoose.Schema.Types.Mixed, required: true },
      },
    ],
    readAt: { type: Date, default: null },
    dismissedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const cachedModel = mongoose.models.RSVPChangeNotificationDB;
if (cachedModel && !cachedModel.schema.path("dismissedAt")) {
  mongoose.deleteModel("RSVPChangeNotificationDB");
}

RSVPChangeNotificationSchema.index({ createdAt: -1 });

const RSVPChangeNotificationDB =
  mongoose.models.RSVPChangeNotificationDB ||
  mongoose.model("RSVPChangeNotificationDB", RSVPChangeNotificationSchema);

export default RSVPChangeNotificationDB;
