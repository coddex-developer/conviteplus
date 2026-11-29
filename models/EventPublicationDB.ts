import mongoose, { type InferSchemaType, type Model } from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true },
  chargeId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  kind: { type: String, enum: ["package", "monthly"], required: true },
  peoplePerEvent: { type: Number, required: true },
}, { timestamps: true });

type EventPublication = InferSchemaType<typeof schema>;
const EventPublicationDB = (mongoose.models.EventPublicationDB as Model<EventPublication> | undefined)
  ?? mongoose.model<EventPublication>("EventPublicationDB", schema);
export default EventPublicationDB;
