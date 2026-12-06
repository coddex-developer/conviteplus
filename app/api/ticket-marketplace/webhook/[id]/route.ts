import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { validMercadoPagoSignature } from "@/lib/mercado-pago";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import { reconcileTestPayment } from "@/lib/ticketing/orders";
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const settings = marketplaceSettings();
  if (!settings) return new NextResponse(null, { status: 404 });
  const paymentId = request.nextUrl.searchParams.get("data.id") ?? "";
  const signature = request.headers.get("x-signature") ?? "";
  const requestId = request.headers.get("x-request-id") ?? "";
  if (!validMercadoPagoSignature(settings.webhookSecret, paymentId, requestId, signature)) return new NextResponse(null, { status: 401 });
  const body = await request.json().catch(() => null);
  if (body?.type !== "payment" || String(body?.data?.id) !== paymentId) return new NextResponse(null, { status: 400 });
  try { await dbConnect(); return new NextResponse(null, { status: await reconcileTestPayment((await params).id, paymentId) ? 200 : 503 }); }
  catch { return new NextResponse(null, { status: 503 }); }
}
