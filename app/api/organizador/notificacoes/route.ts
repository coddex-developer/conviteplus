import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";

export async function GET(request: NextRequest) {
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

export async function PATCH(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  await dbConnect();
  const events = await EventDB.find({ organizationId: scope.organizationId, archivedAt: null }).select("_id").lean();
  const body = await request.json().catch(() => null);
  if (!body || !Array.isArray(body.ids) || body.ids.length > 100 || body.ids.some((id: unknown) => typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id))) return NextResponse.json({ message: "Notificações inválidas" }, { status: 400 });
  if (body.kind === "billing") {
    await BillingLedgerDB.updateMany({ _id: { $in: body.ids }, organizationId: scope.organizationId, mode: await mercadoPagoActiveMode(), kind: "subscription_renewed", state: "active", organizerReadAt: null }, { $set: { organizerReadAt: new Date() } });
    return NextResponse.json({ ok: true });
  }
  await RSVPChangeNotificationDB.updateMany({ _id: { $in: body.ids }, eventId: { $in: events.map(event => event._id) }, organizerReadAt: null }, { $set: { organizerReadAt: new Date() } });
  return NextResponse.json({ ok: true });
}
