import mongoose from "mongoose";

const schema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    publicContactUserId: { type: mongoose.Schema.Types.ObjectId, ref: "UserDB", default: null },
    eventQuotaGuard: { type: Number, default: 0 },
    ticketCommissionBps:{type:Number,default:null,min:0,max:10000,validate:(v:number|null)=>v===null||Number.isSafeInteger(v)},
    ticketMinimumFeeCents:{type:Number,default:null,min:0,max:99999999,validate:(v:number|null)=>v===null||Number.isSafeInteger(v)},
    active: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

if (mongoose.models.OrganizationDB && (!mongoose.models.OrganizationDB.schema.path("publicContactUserId")||!mongoose.models.OrganizationDB.schema.path("ticketCommissionBps"))) mongoose.deleteModel("OrganizationDB");
const OrganizationDB = mongoose.models.OrganizationDB || mongoose.model("OrganizationDB", schema);
export default OrganizationDB;
