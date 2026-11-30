import { NextRequest, NextResponse } from "next/server";
import { checkoutOrderId, hashCheckoutReturnToken } from "@/lib/checkout-return";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { issueSession } from "@/lib/session";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!checkoutOrderId.test(orderId)) {
    return NextResponse.redirect(new URL("/organizador/assinatura", request.url));
  }
  const scope = await getOrganizerScope(request);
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
      }).select("+checkoutReturnTokenHash buyerId organizationId").lean();

      if (order) {
        const [user, membership, organization] = await Promise.all([
          UserDB.exists({ _id: order.buyerId, role: "organizer", active: true, emailVerifiedAt: { $type: "date" } }),
          OrganizationMemberDB.exists({ userId: order.buyerId, organizationId: order.organizationId, active: true }),
          OrganizationDB.exists({ _id: order.organizationId, active: true }),
        ]);
        if (user && membership && organization) {
          const response = NextResponse.redirect(new URL("/organizador", request.url));
          response.headers.set("Cache-Control", "private, no-store");
          response.headers.set("Referrer-Policy", "no-referrer");
          await issueSession(response, "organizer", order.buyerId, order.organizationId);
          return response;
        }
      }
    }
  }

  const destination = scope ? "/organizador" : `/entrar?next=${encodeURIComponent("/organizador")}`;
  return NextResponse.redirect(new URL(destination, request.url), {
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
