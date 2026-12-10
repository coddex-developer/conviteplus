import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { requireOrganizerFinancialMfa } from "@/lib/organizer-financial-mfa";
import { isSellerOwner } from "@/lib/ticketing/marketplace";

import {closeUnpaidCheckout} from "@/lib/checkout-closure";

async function handlePOST(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  if (!await isSellerOwner(scope)) return NextResponse.json({ code: "FORBIDDEN", message: "Somente o proprietário pode cancelar a compra." }, { status: 403 });
  const proof = await requireOrganizerFinancialMfa(request, scope);
  if (proof instanceof NextResponse) return proof;
  const { orderId } = await params;
  if (!mongoose.isObjectIdOrHexString(orderId)) return NextResponse.json({ message: "Pedido inválido." }, { status: 400 });
  const result=await closeUnpaidCheckout(orderId,scope.organizationId);
  if(!result.closed)return NextResponse.json({code:"CHECKOUT_REVIEW_REQUIRED",message:result.message},{status:result.notFound?404:409,headers:{"Cache-Control":"private, no-store"}});
  return NextResponse.json({canceled:true},{headers:{"Cache-Control":"private, no-store"}});
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/checkout/[orderId]/cancelar", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePOST);
