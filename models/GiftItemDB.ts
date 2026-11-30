import mongoose, { type InferSchemaType, type Model } from "mongoose";

const reservation = new mongoose.Schema({
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true },
  guestName: { type: String, required: true },
});

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String, trim: true, maxlength: 300, default: "" },
  order: { type: Number, min: 0, default: 0, index: true },
  url: { type: String, default: "" },
  image: { type: String, default: "" },
  quantity: { type: Number, required: true },
  received: { type: Number, required: true, default: 0 },
  reservations: { type: [reservation], default: [] },
  receivedFrom: { type: [reservation], default: [] },
}, { timestamps: true, optimisticConcurrency: true });

type GiftItem = InferSchemaType<typeof schema>;
const cachedModel = mongoose.models.GiftItemDB;
if (cachedModel && (!cachedModel.schema.path("description") || !cachedModel.schema.path("order"))) {
  mongoose.deleteModel("GiftItemDB");
}
const GiftItemDB = (mongoose.models.GiftItemDB as Model<GiftItem> | undefined)
  ?? mongoose.model<GiftItem>("GiftItemDB", schema);
export default GiftItemDB;
