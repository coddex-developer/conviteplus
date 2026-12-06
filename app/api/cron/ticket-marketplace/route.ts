import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import { reconcileAuthorizedOrder } from "@/lib/ticketing/reconcile-order";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
export const maxDuration = 60;
export async function GET(request: NextRequest) {
  const secret = process.env.TICKETING_CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + (secret ?? ""));
  if (!secret || secret.length < 32 || actual.length !== expected.length || !timingSafeEqual(actual,expected)) return new NextResponse(null,{status:401});
  if (!marketplaceSettings()) return new NextResponse(null,{status:404});
  try {
    await dbConnect();
    const now = new Date();
    // Small bounded batch. A lease prevents duplicate invocations and preserves fairness across orders.
    const order = await EventTicketOrderDB.findOneAndUpdate({ mode:"test", status:{ $in:["creating","pending","review","approved","in_mediation","charged_back","expired"] }, $or:[{nextReconcileAt:null},{nextReconcileAt:{$lte:now}}] },{$set:{nextReconcileAt:new Date(now.getTime()+300000)}},{new:true,sort:{nextReconcileAt:1,_id:1}}).select("_id expiresAt");
    if (!order) return NextResponse.json({checked:0},{headers:{"Cache-Control":"no-store"}});
    let outcome = "unavailable";
    try { outcome = await reconcileAuthorizedOrder(String(order._id),{admin:true}); } catch { /* retry on a subsequent invocation */ }
    if (outcome === "no_payment" && order.expiresAt <= now) await EventTicketOrderDB.updateOne({_id:order._id,status:{$in:["creating","pending"]}},{$set:{status:"review",financialReview:true,reviewReason:"expired_unverified"}});
    await EventTicketOrderDB.updateOne({_id:order._id},{$set:{nextReconcileAt:new Date(Date.now()+(outcome==="checked"?3600000:900000))}});
    return NextResponse.json({checked:1,outcome},{headers:{"Cache-Control":"no-store"}});
  } catch { return new NextResponse(null,{status:503}); }
}
