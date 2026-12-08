import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { checkoutOrderId, checkoutPath, hashCheckoutReturnToken } from "@/lib/checkout-return";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { issueSession } from "@/lib/session";
import { syncMercadoPagoPayment } from "@/lib/mercado-pago-payment-sync";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

async function handleGET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!checkoutOrderId.test(orderId)) {
    return NextResponse.redirect(new URL("/organizador/assinatura", request.url));
  }
  const paymentId = request.nextUrl.searchParams.get("payment_id")
    ?? request.nextUrl.searchParams.get("collection_id");
  const destinationPath = checkoutPath(orderId, paymentId);
  const scope = await getOrganizerScope(request);
  let authorizedOrder = scope
    ? await CheckoutOrderDB.findOne({ _id: orderId, organizationId: scope.organizationId }).lean()
    : null;
  let restoredScope = scope;
  if (!scope) {
    const tokenHash = hashCheckoutReturnToken(request.nextUrl.searchParams.get("return_token"));
    if (tokenHash) {
      const order = await CheckoutOrderDB.findOneAndUpdate({
        _id: orderId,
        checkoutReturnTokenHash: tokenHash,
        checkoutReturnTokenExpiresAt: { $gt: new Date() },
        checkoutReturnTokenUsedAt: null,
      }, {
        $set: { checkoutReturnTokenUsedAt: new Date() },
      }, {
        new: true,
      }).select("+checkoutReturnTokenHash").lean();

      if (order) {
        const [user, membership, organization] = await Promise.all([
          UserDB.exists({ _id: order.buyerId, role: "organizer", active: true, emailVerifiedAt: { $type: "date" } }),
          OrganizationMemberDB.exists({ userId: order.buyerId, organizationId: order.organizationId, active: true }),
          OrganizationDB.exists({ _id: order.organizationId, active: true }),
        ]);
        if (user && membership && organization) {
          authorizedOrder = order;
          restoredScope = { userId: order.buyerId, organizationId: order.organizationId };
        }
      }
    }
  }

  if (authorizedOrder && restoredScope) {
    try {
      await syncMercadoPagoPayment(authorizedOrder, paymentId ?? undefined);
    } catch {
      logApiError("Não foi possível reconciliar o pagamento no retorno do checkout.");
    }
    const response = NextResponse.redirect(new URL(destinationPath, request.url));
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    if (!scope) {
      // A payment return proof restores access but is not a fresh account authentication.
      await issueSession(response, "organizer", restoredScope.userId, restoredScope.organizationId, { authenticatedAt: new Date(0) });
    }
    return response;
  }

  return NextResponse.redirect(new URL(`/entrar?next=${encodeURIComponent(destinationPath)}`, request.url), {
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/checkout/[orderId]/retorno", kind: "callback",
  body: { type: "none" }, origin: "none",
  rate: { limit: 60, seconds: 60 },
  reason: "Sessão do mesmo organizador ou token de retorno de uso único, com revalidação de usuário e vínculo.",
  response: "preserve",
}, handleGET);
