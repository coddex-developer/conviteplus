import mongoose from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true, unique: true },
  capacity: { type: Number, required: true, min: 1, max: 100000, validate: Number.isSafeInteger },
  maxPerBuyer:{type:Number,default:10,min:1,max:10,validate:Number.isSafeInteger},
  allocated: { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger },
  enabled: { type: Boolean, default: false },
  publicListing:{type:Boolean,default:false},
  waitlistEnabled:{type:Boolean,default:false},
  detailsRevision:{type:Number,default:0,min:0},
  changeNoticePending:{type:Boolean,default:false},
  changeNoticeCursor:{type:mongoose.Schema.Types.ObjectId,default:null},
  nextReminderSweepAt:{type:Date,default:null},
  postEventReportQueuedAt:{type:Date,default:null},
  salesClosedAt:{type:Date,default:null},
  cancelledAt: { type: Date, default: null },
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  cancelNoticeCursor:{type:mongoose.Schema.Types.ObjectId,default:null},
  cancelNoticeFinishedAt:{type:Date,default:null},
  cancellationReason: { type: String, default: "", maxlength: 500 },
  autoRefundsAuthorizedAt: { type: Date, default: null },
  autoRefundsAuthorizedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  nextRefundBatchAt: { type: Date, default: null },
  registrationClosesAt: { type: Date, required: true },
  organizerDisplayName: { type: String, default: "", maxlength: 100 },
  publicRules: { type: String, default: "", maxlength: 2000 },
  ticketAppearance: { type: String, enum: ["classic", "night", "festival"], default: "classic" },
  reviewedAt: { type: Date, default: null },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  reviewVersion: { type: Number, default: 0 },
}, { timestamps: true });

export default mongoose.models.EventTicketConfigDB || mongoose.model("EventTicketConfigDB", schema);
