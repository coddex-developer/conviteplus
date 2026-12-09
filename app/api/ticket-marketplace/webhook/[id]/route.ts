import { withWebhookReplayProtection } from "@/lib/webhook-replay";
import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { validMercadoPagoSignature } from "@/lib/mercado-pago";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import {readSmallJson} from "@/lib/ticketing/request-body";
import {startWebhookEvent,finishWebhookEvent} from "@/lib/mercado-pago-webhook-log";
import { reconcileTestPayment } from "@/lib/ticketing/orders";
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const settings = (await marketplaceSettings());
  if (!settings) return new NextResponse(null, { status: 404 });
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/.test(id) || request.nextUrl.searchParams.getAll("data.id").length !== 1) return new NextResponse(null, { status: 400 });
  const paymentId = request.nextUrl.searchParams.get("data.id") ?? "";
  const signature = request.headers.get("x-signature") ?? "";
  const requestId = request.headers.get("x-request-id") ?? "";
  if (!/^\d{1,30}$/.test(paymentId) || !validMercadoPagoSignature(settings.webhookSecret, paymentId, requestId, signature)) return new NextResponse(null, { status: 401 });
  const raw=await readSmallJson(request,8192);
  const body=raw&&typeof raw==="object"&&!Array.isArray(raw)?raw as {type?:unknown;data?:{id?:unknown}}:null;
  if (body?.type !== "payment" || String(body?.data?.id) !== paymentId) return new NextResponse(null, { status: 400 });
  let logId:unknown=null;
  try { await dbConnect();
    return await withWebhookReplayProtection("marketplace:"+settings.mode+":"+id+":"+paymentId,requestId,signature,async()=>{
    if(/^[A-Za-z0-9_.:-]{1,150}$/.test(requestId))logId=await startWebhookEvent({mode:settings.mode,type:"ticket-marketplace.payment",resourceId:id+":"+paymentId,requestId});
    const ok=await reconcileTestPayment(id,paymentId);await finishWebhookEvent(logId,ok?"processed":"failed");
    return new NextResponse(null,{status:ok?200:503});
    });
  }catch{await finishWebhookEvent(logId,"failed");return new NextResponse(null,{status:503});}
}

export const POST = withApiContract({
  method: "POST", route: "/api/ticket-marketplace/webhook/[id]", kind: "webhook",
  async preflight() { return await marketplaceSettings() ? null : new NextResponse(null, { status: 404 }); },
  body: { type: "raw", maxBytes: 8192 }, origin: "none",
  rate: "none",
  reason: "Assinatura Mercado Pago e correlação exata com data.id antes de conciliação idempotente.",
  response: "preserve",
}, handlePOST);
