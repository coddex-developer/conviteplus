import mongoose from "mongoose";
const lineSchema=new mongoose.Schema({lotId:{type:mongoose.Schema.Types.ObjectId,required:true},ticketIds:{type:[mongoose.Schema.Types.ObjectId],required:true},quantity:{type:Number,required:true,min:1,max:10,validate:Number.isSafeInteger},unitPriceCents:{type:Number,required:true,min:0,max:99999999,validate:Number.isSafeInteger},listPriceCents:{type:Number,required:true,min:0,max:99999999,validate:Number.isSafeInteger},name:{type:String,required:true,maxlength:80}},{_id:false});
const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  organizationId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  lotId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  ticketId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  ticketIds: {type:[mongoose.Schema.Types.ObjectId],default:undefined,immutable:true},
  quantity: {type:Number,default:1,min:1,max:10,validate:Number.isSafeInteger,immutable:true},
  lineItems:{type:[lineSchema],default:undefined,immutable:true},
  unitPriceCents: {type:Number,min:1,validate:Number.isSafeInteger,immutable:true},
  listPriceCents:{type:Number,min:1,validate:Number.isSafeInteger,immutable:true},
  couponId:{type:mongoose.Schema.Types.ObjectId,default:null,immutable:true},
  couponCode:{type:String,default:null,immutable:true,select:false},
  checkoutSlot: {type:Boolean,default:true},
  collectorId: { type: String, required: true, immutable: true },
  mode: { type: String, enum: ["test","production"], immutable:true, default: "test", required: true },
  grossCents: { type: Number, required: true, immutable: true, min: 1, validate: Number.isSafeInteger },
  feeCents: { type: Number, required: true, immutable: true, min: 0, validate: Number.isSafeInteger },
  feeBpsSnapshot:{type:Number,min:0,max:10000,immutable:true,validate:Number.isSafeInteger},
  minimumFeeCentsSnapshot:{type:Number,min:0,max:99999999,immutable:true,validate:Number.isSafeInteger},
  status: { type: String, enum: ["creating", "pending", "review", "approved", "refunded", "charged_back", "in_mediation", "expired"], default: "creating", required: true },
  expiresAt: { type: Date, required: true },
  reservationReleasedAt: { type: Date, default: null },
  emptySearchVerifiedAt: { type: Date, default: null },
  releaseEvidenceKey: { type: String, default: null },
  preferenceId: { type: String, default: null },
  checkoutUrl: { type: String, default: null, select: false },
  paymentId: { type: String },
  approvedAt: { type: Date, default: null },
  reconciliationVersion: { type: Number, default: 0 },
  refundState: { type: String, enum: ["none","requested","submitting","review","confirmed"], default: "none" },
  refundKey: { type: String, default: null, select: false },
  refundRequestedAt: { type: Date, default: null },
  nextRefundBatchAt: { type: Date, default: null },
  refundConfirmedAt: { type: Date, default: null },
  refundReason: { type: String, default: "", maxlength: 500 },
  nextReconcileAt: { type: Date, default: null },
  financialReview: { type: Boolean, default: false },
  reviewReason: { type: String, default: null },
  lastVerifiedAt: { type: Date, default: null },
  netCents: { type: Number, default: null, min: 0, validate: (v: number | null) => v === null || Number.isSafeInteger(v) },
  providerFeeCents: { type: Number, default: null, min: 0, validate: (v: number | null) => v === null || Number.isSafeInteger(v) },
  releaseStatus: { type: String, enum: ["released","pending","unknown"], default: "unknown" },
  releaseAt: { type: Date, default: null },
  refundedCents: { type: Number, min: 0, default: 0, validate: Number.isSafeInteger },
}, { timestamps: true });
schema.index({eventId:1,accountId:1},{name:"one_active_ticket_order",unique:true,partialFilterExpression:{checkoutSlot:true}});
schema.index({eventId:1,accountId:1,status:1});
schema.index({ paymentId: 1 }, { unique: true, sparse: true });
schema.index({ organizationId: 1, createdAt: -1 });
schema.index({ mode: 1, nextReconcileAt: 1 });
export default mongoose.models.EventTicketOrderDB || mongoose.model("EventTicketOrderDB", schema);
