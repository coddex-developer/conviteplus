import { withApiContract } from "@/shared/http/contract";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import { reconcileAuthorizedOrder } from "@/lib/ticketing/reconcile-order";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import {recordTicketWorker} from "@/lib/ticketing/worker-health";
export const maxDuration = 60;
async function handleGET(request: NextRequest) {
  const secret = process.env.TICKETING_CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + (secret ?? ""));
  if (!secret || secret.length < 32 || actual.length !== expected.length || !timingSafeEqual(actual,expected)) return new NextResponse(null,{status:401});
  const settings=await marketplaceSettings();if(!settings)return new NextResponse(null,{status:404});
  try {
    await dbConnect();
    const now = new Date();
    // Small bounded batch. A lease prevents duplicate invocations and preserves fairness across orders.
    const order = await EventTicketOrderDB.findOneAndUpdate({ mode:settings.mode, status:{ $in:["creating","pending","review","approved","in_mediation","charged_back","expired"] }, $or:[{nextReconcileAt:null},{nextReconcileAt:{$lte:now}}] },{$set:{nextReconcileAt:new Date(now.getTime()+300000)}},{new:true,sort:{nextReconcileAt:1,_id:1}}).select("_id expiresAt");
    if (!order) {await recordTicketWorker("marketplace","empty",true);return NextResponse.json({checked:0},{headers:{"Cache-Control":"no-store"}});}
    let outcome = "unavailable";
    try { outcome = await reconcileAuthorizedOrder(String(order._id),{admin:true}); } catch { /* retry on a subsequent invocation */ }
    if (outcome === "no_payment" && order.expiresAt <= now) await EventTicketOrderDB.updateOne({_id:order._id,status:{$in:["creating","pending"]}},{$set:{status:"review",financialReview:true,reviewReason:"expired_unverified"}});
    await EventTicketOrderDB.updateOne({_id:order._id},{$set:{nextReconcileAt:new Date(Date.now()+(outcome==="checked"?3600000:900000))}});
    await recordTicketWorker("marketplace",outcome,["checked","released","no_payment"].includes(outcome));
    return NextResponse.json({checked:1,outcome},{headers:{"Cache-Control":"no-store"}});
  } catch { await recordTicketWorker("marketplace","error",false);return new NextResponse(null,{status:503}); }
}

export const GET = withApiContract({
  method: "GET", route: "/api/cron/ticket-marketplace", kind: "cron",
  body: { type: "none" }, origin: "none",
  rate: "none",
  reason: "Autenticação de máquina com segredo comparado em tempo constante e repetição controlada pelos workers.",
  response: "preserve",
}, handleGET);
