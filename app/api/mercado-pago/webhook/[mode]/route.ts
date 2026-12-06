import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import { decryptAdminSecret } from "@/lib/admin-settings";
import { matchesMercadoPagoEnvironment, mercadoPagoRequest, validMercadoPagoSignature } from "@/lib/mercado-pago";
import {
  checkoutPayment,
  reconcileCheckoutPayment,
  recurringAgreement,
  recurringInvoice,
} from "@/lib/mercado-pago-reconciliation";
import { finishWebhookEvent, startWebhookEvent } from "@/lib/mercado-pago-webhook-log";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import SubscriptionDB from "@/models/SubscriptionDB";

const notificationSchema = z.object({
  type: z.string().optional(),
  topic: z.string().optional(),
  action: z.string().optional(),
  data: z.object({
    id: z.union([z.string(), z.number()]),
  }).optional(),
  id: z.union([z.string(), z.number()]).optional(),
}).refine((value) => Boolean(value.type || value.topic), {
  message: "Tipo de notificação ausente.",
});

const objectId = /^[a-f0-9]{24}$/i;

function getNotificationId(body: unknown, request: NextRequest) {
  const queryId = request.nextUrl.searchParams.get("data.id") ?? request.nextUrl.searchParams.get("data_id");
  if (queryId) return queryId;
  if (typeof body === "object" && body !== null) {
    const record = body as {
      id?: string | number;
      data?: { id?: string | number };
    };
    if (record.data?.id !== undefined) return String(record.data.id);
    if (record.id !== undefined) return String(record.id);
  }
  return request.nextUrl.searchParams.get("id") ?? "";
}

function isEmptyProbe(body: unknown, request: NextRequest) {
  const signature = request.headers.get("x-signature");
  const requestId = request.headers.get("x-request-id");
  const id = getNotificationId(body, request);
  const emptyObject = typeof body === "object"
    && body !== null
    && Object.keys(body as Record<string, unknown>).length === 0;
  return (body === null || emptyObject) && !signature && !requestId && !id;
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (mode !== "test" && mode !== "production") {
    return new NextResponse(null, { status: 404 });
  }
  return new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function HEAD(request: NextRequest, context: { params: Promise<{ mode: string }> }) {
  return GET(request, context);
}

export async function OPTIONS(request: NextRequest, context: { params: Promise<{ mode: string }> }) {
  const response = await GET(request, context);
  response.headers.set("Allow", "GET, HEAD, POST, OPTIONS");
  return response;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (mode !== "test" && mode !== "production") {
    return new NextResponse(null, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  if (isEmptyProbe(body, request)) {
    return new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const probeSignature = request.headers.get("x-signature");
  const probeRequestId = request.headers.get("x-request-id");
  if (mode === "test" && !probeSignature && !probeRequestId) {
    return new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let eventLog: unknown = null;
  try {
    await dbConnect();
    const settings = await MercadoPagoSettingsDB.findOne({ mode })
      .select("+tokenEncrypted +webhookSecretEncrypted")
      .lean();
    const token = decryptAdminSecret(settings?.tokenEncrypted);
    const secret = decryptAdminSecret(settings?.webhookSecretEncrypted);
    if (!settings || !token || !secret) {
      return new NextResponse(null, { status: mode === "test" ? 204 : 503 });
    }

    const id = getNotificationId(body, request);
    const requestId = request.headers.get("x-request-id") ?? "";
    const signature = request.headers.get("x-signature") ?? "";
    if (!validMercadoPagoSignature(secret, id, requestId, signature)) {
      return new NextResponse(null, { status: 401 });
    }

    const parsed = notificationSchema.safeParse(body);
    if (!parsed.success) {
      return new NextResponse(null, { status: 400 });
    }

    const dataId = parsed.data.data?.id;
    if (dataId !== undefined && String(dataId).toLowerCase() !== id.toLowerCase()) {
      return new NextResponse(null, { status: 400 });
    }

    const type = parsed.data.type ?? parsed.data.topic;
    if (!["payment", "subscription_preapproval", "subscription_authorized_payment"].includes(type ?? "")) {
      return new NextResponse(null, { status: 204 });
    }
    eventLog = await startWebhookEvent({ mode, type: type!, resourceId: id, requestId });
    const done = async () => {
      await finishWebhookEvent(eventLog, "processed");
      return new NextResponse(null, { status: 200 });
    };

    if (!settings.firstSignedWebhookAt) {
      const receivedAt = new Date();
      after(async () => {
        await MercadoPagoSettingsDB.updateOne({
          _id: settings._id,
          collectorId: settings.collectorId,
          webhookSecretEncrypted: settings.webhookSecretEncrypted,
          firstSignedWebhookAt: null,
        }, {
          $set: { firstSignedWebhookAt: receivedAt },
        });
      });
    }

    async function lookup(path: string) {
      const response = await mercadoPagoRequest(path, token!);
      if (!response.ok) {
        throw new Error("Mercado Pago indisponível para conciliação.");
      }
      return response.json() as Promise<unknown>;
    }

    if (type === "payment") {
      const payment = checkoutPayment.parse(
        await lookup("/v1/payments/" + encodeURIComponent(id)),
      );
      if (
        payment.id !== id
        || payment.collector_id !== settings.collectorId
        || !matchesMercadoPagoEnvironment(mode, payment.live_mode, settings.testSeller)
      ) {
        return new NextResponse(null, { status: 204 });
      }

      const known = await CheckoutChargeDB.findOne({
        mode,
        providerPaymentId: payment.id,
      }).select("checkoutId").lean();
      if (known) {
        await reconcileCheckoutPayment(String(known.checkoutId), payment);
      } else if (payment.external_reference && objectId.test(payment.external_reference)) {
        const order = await CheckoutOrderDB.exists({
          _id: payment.external_reference,
          kind: "package",
          mode,
        });
        if (order) {
          await reconcileCheckoutPayment(String(order._id), payment);
        }
      }
      return done();
    }

    const invoice = type === "subscription_authorized_payment"
      ? recurringInvoice.parse(await lookup("/authorized_payments/" + encodeURIComponent(id)))
      : null;
    if (invoice && invoice.id !== id) {
      return new NextResponse(null, { status: 204 });
    }

    const preapprovalId = invoice?.preapproval_id ?? id;
    const agreement = recurringAgreement.parse(
      await lookup("/preapproval/" + encodeURIComponent(preapprovalId)),
    );
    if (
      agreement.id !== preapprovalId
      || agreement.collector_id !== settings.collectorId
      || !objectId.test(agreement.external_reference)
    ) {
      return new NextResponse(null, { status: 204 });
    }

    const order = await CheckoutOrderDB.findOne({
      _id: agreement.external_reference,
      mode,
      kind: "monthly",
      providerResourceId: preapprovalId,
    }).lean();
    const terms = agreement.auto_recurring;
    if (
      !order
      || terms.frequency !== 1
      || terms.frequency_type !== "months"
      || terms.currency_id !== "BRL"
      || Math.round(terms.transaction_amount * 100) !== order.amountCents
    ) {
      return new NextResponse(null, { status: 204 });
    }

    await CheckoutOrderDB.updateOne({
      _id: order._id,
      $or: [
        { providerSubscriptionUpdatedAt: null },
        { providerSubscriptionUpdatedAt: { $lte: agreement.last_modified } },
      ],
    }, {
      $set: {
        providerSubscriptionState: agreement.status,
        providerSubscriptionUpdatedAt: agreement.last_modified,
      },
      // A canceled agreement may still have an unsettled invoice; release the checkout lock only after reconciliation.
    });

    if (agreement.status === "cancelled") {
      await SubscriptionDB.updateOne(
        { organizationId: order.organizationId, providerSubscriptionId: preapprovalId },
        {
          $set: {
            status: "cancellation_scheduled",
            providerSubscriptionId: order.providerResourceId ?? preapprovalId,
            providerSubscriptionState: agreement.status,
            cancellationScheduledAt: agreement.last_modified,
            suspendedReason: null,
          },
        },
      );
      if(mode==="production"){
        try{
          const cancelledSubscription = await SubscriptionDB.findOne({organizationId:order.organizationId,providerSubscriptionId:preapprovalId,status:"cancellation_scheduled"}).lean();
          if(cancelledSubscription){
          const {notifyOrganizationOwner}=await import("@/lib/notifications/triggers");
          await notifyOrganizationOwner("subscription_cancelled",order.organizationId,{mode,dedupeKey:`subscription_cancelled:${cancelledSubscription._id}:${cancelledSubscription.expiresAt.toISOString()}`,payload:{planName:cancelledSubscription.planName,scheduled:cancelledSubscription.expiresAt.getTime()>Date.now(),expiresAt:cancelledSubscription.expiresAt.toISOString()}});
          const {flushOutboxSoon}=await import("@/lib/notifications/flush");flushOutboxSoon(3);
          }
        }catch(error){console.error("Falha ao agendar aviso de cancelamento",error);}
      }
    }

    if (invoice?.payment) {
      const payment = checkoutPayment.parse(
        await lookup("/v1/payments/" + encodeURIComponent(invoice.payment.id)),
      );
      if (
        payment.id === invoice.payment.id
        && payment.collector_id === settings.collectorId
        && matchesMercadoPagoEnvironment(mode, payment.live_mode, settings.testSeller)
      ) {
        await reconcileCheckoutPayment(String(order._id), payment);
      }
    }

    return done();
  } catch (error) {
    await finishWebhookEvent(eventLog, "failed", error);
    console.error("Erro ao processar webhook do Mercado Pago:", error);
    return new NextResponse(null, { status: 503 });
  }
}
