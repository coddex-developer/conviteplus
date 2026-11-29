import mongoose, { type InferSchemaType, type Model } from "mongoose";

const reservation = new mongoose.Schema({
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
  guestName: { type: String, required: true },
});

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true },
  url: { type: String, default: "" },
  image: { type: String, default: "" },
  quantity: { type: Number, required: true },
  received: { type: Number, required: true, default: 0 },
  reservations: { type: [reservation], default: [] },
  receivedFrom: { type: [reservation], default: [] },
}, { timestamps: true, optimisticConcurrency: true });

type GiftItem = InferSchemaType<typeof schema>;
const GiftItemDB = (mongoose.models.GiftItemDB as Model<GiftItem> | undefined)
  ?? mongoose.model<GiftItem>("GiftItemDB", schema);
export default GiftItemDB;
