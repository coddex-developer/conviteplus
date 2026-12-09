import { withApiContract } from "@/shared/http/contract";
import { z } from "zod";
import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";

 const MarkRead = z.object({
  ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(100),
  kind: z.literal("billing").optional(),
}).strict();

async function handleGET(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  try {
    await dbConnect();
    const events = await EventDB.find({ organizationId: scope.organizationId, archivedAt: null }).select("_id").lean();
    const pending = await ParticipationRequestDB.countDocuments({ eventId: { $in: events.map(event => event._id) }, status: "pending" });
    const unread = await RSVPChangeNotificationDB.countDocuments({ eventId: { $in: events.map(event => event._id) }, organizerReadAt: null });
    const billingUnread = await BillingLedgerDB.countDocuments({ organizationId: scope.organizationId, kind: "subscription_renewed", mode: await mercadoPagoActiveMode(), state: "active", organizerReadAt: null });
    return NextResponse.json({ pending, unread, billingUnread }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Não foi possível carregar os pedidos." }, { status: 500 });
  }
}

async function handlePATCH(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const parsed = MarkRead.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Notificações inválidas", issues: parsed.error.issues }, { status: 400 });
  const body = { ...parsed.data, ids: [...new Set(parsed.data.ids)] };
  await dbConnect();
  const events = await EventDB.find({ organizationId: scope.organizationId, archivedAt: null }).select("_id").lean();
  if (body.kind === "billing") {
    await BillingLedgerDB.updateMany({ _id: { $in: body.ids }, organizationId: scope.organizationId, mode: await mercadoPagoActiveMode(), kind: "subscription_renewed", state: "active", organizerReadAt: null }, { $set: { organizerReadAt: new Date() } });
    return NextResponse.json({ ok: true });
  }
  await RSVPChangeNotificationDB.updateMany({ _id: { $in: body.ids }, eventId: { $in: events.map(event => event._id) }, organizerReadAt: null }, { $set: { organizerReadAt: new Date() } });
  return NextResponse.json({ ok: true });
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/notificacoes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/notificacoes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);
