import { withApiContract } from "@/shared/http/contract";
import {z} from "zod";
import {readSmallJson} from "@/lib/ticketing/request-body";
import { ticketValue } from "@/lib/ticketing/settings";
import { NextRequest, NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import { getGuestSessionIdentity } from "@/lib/guest-auth";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { marketplaceSettings, isSellerOwner } from "@/lib/ticketing/marketplace";
import { requestRefund, approveRefund } from "@/lib/ticketing/refunds";
import { allowFinancialAction } from "@/lib/ticketing/financial-rate";
import { requireOrganizerFinancialMfa } from "@/lib/organizer-financial-mfa";
export const maxDuration = 60;
const result = (code: string, status = 200) => NextResponse.json({ code }, { status, headers: { "Cache-Control": "private, no-store" } });
async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const settings=await marketplaceSettings();if(!settings||(await ticketValue(settings.mode==="test"?"TICKETING_REFUNDS_TEST_ENABLED":"TICKETING_REFUNDS_ENABLED"))!=="true")return result("UNAVAILABLE",404);
  if (request.headers.get("origin") !== request.nextUrl.origin || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return result("FORBIDDEN", 403);
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return result("NOT_FOUND", 404);
  const parsed=z.discriminatedUnion("action",[z.object({action:z.literal("request"),reason:z.string().trim().min(3).max(500)}).strict(),z.object({action:z.literal("approve"),confirmed:z.literal(true)}).strict()]).safeParse(await readSmallJson(request,4096));
  if(!parsed.success)return result("INVALID_REQUEST",400);const body=parsed.data;
  try {
    await dbConnect();
    if(body.action==="request") {
      const actor = await getGuestSessionIdentity(request);
      if (!actor) return result("FORBIDDEN", 403);
      if (!await allowFinancialAction("refund-request", actor.accountId, 3)) return result("RATE_LIMITED", 429);
      return await requestRefund(id, actor.accountId, body.reason.trim()) ? result("REQUESTED") : result("CONFLICT", 409);
    }
    if(body.action==="approve") {
      const actor = await getOrganizerScope(request);
      if (!actor || !await isSellerOwner(actor)) return result("FORBIDDEN", 403);
      const proof = await requireOrganizerFinancialMfa(request, actor);
      if (proof instanceof NextResponse) return proof;
      if (!await allowFinancialAction("refund-approve", String(actor.userId), 3)) return result("RATE_LIMITED", 429);
      const outcome = await approveRefund(id, actor);
      return result(outcome.toUpperCase(), outcome === "confirmed" || outcome === "review" ? 200 : outcome === "conflict" ? 409 : 503);
    }
    return result("INVALID_REQUEST", 400);
  } catch { return result("UNAVAILABLE", 503); }
}

export const POST = withApiContract({
  method: "POST", route: "/api/ticket-marketplace/orders/[id]/refund", kind: "capability",
  async preflight() { const settings = await marketplaceSettings(); return settings && await ticketValue(settings.mode === "test" ? "TICKETING_REFUNDS_TEST_ENABLED" : "TICKETING_REFUNDS_ENABLED") === "true" ? null : new NextResponse(null, { status: 404 }); },
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: "handler",
  reason: "O handler autentica o papel real e limita por identidade com allowFinancialAction antes do serviço financeiro.",
}, handlePOST);
