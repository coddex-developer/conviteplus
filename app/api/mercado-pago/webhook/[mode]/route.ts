import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import { decryptAdminSecret } from "@/lib/admin-settings";
import { mercadoPagoRequest, validMercadoPagoSignature } from "@/lib/mercado-pago";
import { checkoutPayment, reconcileCheckoutPayment, recurringAgreement, recurringInvoice } from "@/lib/mercado-pago-reconciliation";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import SubscriptionDB from "@/models/SubscriptionDB";

const notification = z.object({ type: z.string(), data: z.object({ id: z.union([z.string(), z.number()]) }) });
const objectId = /^[a-f0-9]{24}$/i;

export async function POST(request: NextRequest, { params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (mode !== "test" && mode !== "production") return new NextResponse(null, { status: 404 });
  try {
    await dbConnect();
    const settings = await MercadoPagoSettingsDB.findOne({ mode }).select("+tokenEncrypted +webhookSecretEncrypted").lean();
    const token = decryptAdminSecret(settings?.tokenEncrypted);
    const secret = decryptAdminSecret(settings?.webhookSecretEncrypted);
    if (!settings || !token || !secret) return new NextResponse(null, { status: 503 });

    const id = request.nextUrl.searchParams.get("data.id") ?? "";
    if (!validMercadoPagoSignature(secret, id, request.headers.get("x-request-id") ?? "", request.headers.get("x-signature") ?? "")) {
      return new NextResponse(null, { status: 401 });
    }
    const parsed = notification.safeParse(await request.json().catch(() => null));
    if (!parsed.success || String(parsed.data.data.id).toLowerCase() !== id.toLowerCase()) return new NextResponse(null, { status: 400 });
    const type = parsed.data.type;
    if (!["payment", "subscription_preapproval", "subscription_authorized_payment"].includes(type)) return new NextResponse(null, { status: 204 });

    async function lookup(path: string) {
      const response = await mercadoPagoRequest(path, token!);
      if (!response.ok) throw new Error("Mercado Pago indisponível para conciliação.");
      return response.json() as Promise<unknown>;
    }
    if (type === "payment") {
      const payment = checkoutPayment.parse(await lookup("/v1/payments/" + encodeURIComponent(id)));
      if (payment.id !== id || payment.collector_id !== settings.collectorId ||
        payment.live_mode !== (mode === "production")) return new NextResponse(null, { status: 204 });
      const known = await CheckoutChargeDB.findOne({ mode, providerPaymentId: payment.id }).select("checkoutId").lean();
      if (known) await reconcileCheckoutPayment(String(known.checkoutId), payment);
      else if (payment.external_reference && objectId.test(payment.external_reference)) {
        const order = await CheckoutOrderDB.exists({ _id: payment.external_reference, kind: "package", mode });
        if (order) await reconcileCheckoutPayment(String(order._id), payment);
      }
      return new NextResponse(null, { status: 204 });
    }
    const invoice = type === "subscription_authorized_payment"
      ? recurringInvoice.parse(await lookup("/authorized_payments/" + encodeURIComponent(id))) : null;
    if (invoice && invoice.id !== id) return new NextResponse(null, { status: 204 });
    const preapprovalId = invoice?.preapproval_id ?? id;
    const agreement = recurringAgreement.parse(await lookup("/preapproval/" + encodeURIComponent(preapprovalId)));
    if (agreement.id !== preapprovalId || agreement.collector_id !== settings.collectorId || !objectId.test(agreement.external_reference)) {
      return new NextResponse(null, { status: 204 });
    }
    const order = await CheckoutOrderDB.findOne({ _id: agreement.external_reference, mode, kind: "monthly", providerResourceId: preapprovalId }).lean();
    const terms = agreement.auto_recurring;
    if (!order || terms.frequency !== 1 || terms.frequency_type !== "months" ||
      terms.currency_id !== "BRL" || Math.round(terms.transaction_amount * 100) !== order.amountCents) {
      return new NextResponse(null, { status: 204 });
    }
    await CheckoutOrderDB.updateOne({ _id: order._id, $or: [
      { providerSubscriptionUpdatedAt: null }, { providerSubscriptionUpdatedAt: { $lte: agreement.last_modified } },
    ] }, { $set: { providerSubscriptionState: agreement.status, providerSubscriptionUpdatedAt: agreement.last_modified },
      ...(agreement.status === "cancelled" ? { $unset: { monthlySlot: 1 } } : {}),
    });
    if (agreement.status === "cancelled") {
      await SubscriptionDB.updateOne(
        { organizationId: order.organizationId },
        { $set: {
          status: "cancellation_scheduled",
          providerSubscriptionId: order.providerResourceId ?? preapprovalId,
          providerSubscriptionState: agreement.status,
          cancellationScheduledAt: agreement.last_modified,
          suspendedReason: null,
        } },
      );
    }
    if (invoice?.payment) {
      const payment = checkoutPayment.parse(await lookup("/v1/payments/" + encodeURIComponent(invoice.payment.id)));
      if (payment.id === invoice.payment.id && payment.collector_id === settings.collectorId &&
        payment.live_mode === (mode === "production")) {
        await reconcileCheckoutPayment(String(order._id), payment);
      }
    }
    return new NextResponse(null, { status: 204 });
  } catch {
    return new NextResponse(null, { status: 503 });
  }
}
