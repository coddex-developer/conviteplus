import { NextRequest, NextResponse } from "next/server";
import { checkoutOrderId, checkoutPath } from "@/lib/checkout-return";
import { getOrganizerScope } from "@/lib/organizer-auth";

export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!checkoutOrderId.test(orderId)) {
    return NextResponse.redirect(new URL("/organizador/assinatura", request.url));
  }
  const query = request.nextUrl.searchParams;
  const path = checkoutPath(orderId, query.get("payment_id") ?? query.get("collection_id"));
  const scope = await getOrganizerScope(request);
  const destination = scope ? path : `/entrar?next=${encodeURIComponent(path)}`;
  return NextResponse.redirect(new URL(destination, request.url), { headers: { "Cache-Control": "private, no-store" } });
}
