import mongoose, { type InferSchemaType, type Model } from "mongoose";

const reservation = new mongoose.Schema({
  accountId: { type: mongoose.Schema.Types.ObjectId, default: null, required: function(this: { guestId?: unknown }) { return !this.guestId; } },
  guestId: { type: mongoose.Schema.Types.ObjectId, ref: "RSVPDB", default: null },
  reservedAt: { type: Date, default: null },
  assisted: { type: Boolean, default: false },
  guestName: { type: String, required: true },
});

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true },
  description: { type: String, trim: true, maxlength: 300, default: "" },
  order: { type: Number, min: 0, default: 0, index: true },
  url: { type: String, default: "" },
  image: { type: String, default: "" },
  kind: { type: String, enum: ["physical", "pix"], default: "physical" },
  pixKey: { type: String, default: "", maxlength: 100 },
  pixQr: { type: String, default: "" },
  pixCopyPaste: { type: String, default: "", maxlength: 512 },
  suggestedAmount: { type: Number, default: 0, min: 0 },
  quantity: { type: Number, required: true },
  received: { type: Number, required: true, default: 0 },
  reservations: { type: [reservation], default: [] },
  receivedFrom: { type: [reservation], default: [] },
}, { timestamps: true, optimisticConcurrency: true });

type GiftItem = InferSchemaType<typeof schema>;
const cachedModel = mongoose.models.GiftItemDB;
if (cachedModel && (!cachedModel.schema.path("description") || !cachedModel.schema.path("order") || !cachedModel.schema.path("kind") || !cachedModel.schema.path("reservations.guestId"))) {
  mongoose.deleteModel("GiftItemDB");
}
const GiftItemDB = (mongoose.models.GiftItemDB as Model<GiftItem> | undefined)
  ?? mongoose.model<GiftItem>("GiftItemDB", schema);
export default GiftItemDB;
