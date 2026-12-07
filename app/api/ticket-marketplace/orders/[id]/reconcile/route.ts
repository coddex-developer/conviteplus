import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getAdminSession } from "@/lib/admin-auth";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { getGuestSessionIdentity } from "@/lib/guest-auth";
import { isSellerOwner, marketplaceSettings } from "@/lib/ticketing/marketplace";
import { reconcileAuthorizedOrder, type OrderReadScope } from "@/lib/ticketing/reconcile-order";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import { recordAudit } from "@/lib/audit";
import GuestAccountDB from "@/models/GuestAccountDB";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };
const result = (code: string, status = 200) => NextResponse.json({ code }, { status, headers });
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await marketplaceSettings())) return result("UNAVAILABLE", 404);
  if (request.headers.get("origin") !== request.nextUrl.origin || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return result("FORBIDDEN", 403);
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return result("NOT_FOUND", 404);
  const body = await request.json().catch(() => null);
  if (!body || Object.keys(body).length !== 1 || !["guest","organizer","admin"].includes(body.role)) return result("INVALID_REQUEST", 400);
  try {
    await dbConnect();
    let scope: OrderReadScope;
    let subject: string;
    if (body.role === "admin") {
      const actor = await getAdminSession(request);
      if (!actor) return result("FORBIDDEN", 403);
      scope = { admin: true }; subject = actor.id;
    } else if (body.role === "organizer") {
      const actor = await getOrganizerScope(request);
      if (!actor || !await isSellerOwner(actor)) return result("FORBIDDEN", 403);
      scope = { organizationId: actor.organizationId }; subject = String(actor.userId);
    } else {
      const actor = await getGuestSessionIdentity(request);
      if (!actor || !await GuestAccountDB.exists({ _id: actor.accountId, active: { $ne: false }, emailVerified: true })) return result("FORBIDDEN", 403);
      scope = { accountId: actor.accountId }; subject = actor.accountId;
    }
    if (!await allowFinancialAction("reconcile:" + body.role, subject, 4)) return result("RATE_LIMITED", 429);
    const outcome = await reconcileAuthorizedOrder(id, scope);
    if (outcome === "rate_limited") return result("RATE_LIMITED", 429);
    if (outcome === "not_found") return result("NOT_FOUND", 404);
    if (outcome === "unavailable") return result("UNAVAILABLE", 503);
    if (body.role === "admin" || body.role === "organizer") await recordAudit({ actorId: subject, role: body.role, resourceId: id, organizationId: "organizationId" in scope ? scope.organizationId : null, action: "ticket.order.reconcile" });
    return result(outcome === "checked" || outcome === "released" ? "CHECKED" : "NO_PAYMENT");
  } catch { return result("UNAVAILABLE", 503); }
}
