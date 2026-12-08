import mongoose from "mongoose";

const schema = new mongoose.Schema({
  eventId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  accountId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  holderAccountId:{type:mongoose.Schema.Types.ObjectId,default:null},
  lotId: { type: mongoose.Schema.Types.ObjectId, default: null },
  tokenHash: { type: String, required: true, select: false },
  tokenExpiresAt: { type: Date, default: null },
  orderId: { type: mongoose.Schema.Types.ObjectId, default: null },
  seatNumber: { type:Number,default:1,min:1,max:10,validate:Number.isSafeInteger,immutable:true },
  status: { type: String, enum: ["reserved", "issued", "used", "cancelled"], default: "issued", required: true },
  reminderKey:{type:String,default:null},
  checkedInAt: { type: Date, default: null },
  checkedInBy: { type: mongoose.Schema.Types.ObjectId, default: null },
}, { timestamps: true });

schema.index({ eventId:1,accountId:1 },{name:"free_ticket_per_account",unique:true,partialFilterExpression:{orderId:null}});
schema.index({orderId:1,seatNumber:1},{name:"ticket_order_seat",unique:true,partialFilterExpression:{orderId:{$type:"objectId"}}});
schema.index({eventId:1,accountId:1,status:1});
schema.index({ tokenHash: 1 }, { unique: true });
schema.index({ eventId: 1, status: 1 });
schema.index({holderAccountId:1,status:1});

export default mongoose.models.EventTicketDB || mongoose.model("EventTicketDB", schema);
