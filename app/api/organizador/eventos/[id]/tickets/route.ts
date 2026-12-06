import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { getOrganizerScope } from "@/lib/organizer-auth";
import { withDbTransaction } from "@/lib/db-transaction";
import EventDB from "@/models/EventDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import RSVPDB from "@/models/RSVPDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";

async function authorize(request: NextRequest, id: string) {
  if (process.env.TICKETING_EXPERIMENTAL !== "true" || !/^[a-f0-9]{24}$/i.test(id)) return null;
  await dbConnect();
  const scope = await getOrganizerScope(request);
  if (!scope || !await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, role: "owner", active: true })) return null;
  return { scope, eventId: new Types.ObjectId(id) };
}
type Context = { params: Promise<{ id: string }> };
export async function GET(request: NextRequest, context: Context) {
  const auth = await authorize(request, (await context.params).id);
  if (!auth || !await EventDB.exists({ _id: auth.eventId, organizationId: auth.scope.organizationId, archivedAt: null })) return new NextResponse(null, { status: 404 });
  const config = await EventTicketConfigDB.findOne({ eventId: auth.eventId }).lean();
  const used = await EventTicketDB.countDocuments({ eventId: auth.eventId, status: "used" });
  return NextResponse.json({ config, used }, { headers: { "Cache-Control": "no-store" } });
}
export async function PUT(request: NextRequest, context: Context) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return new NextResponse(null, { status: 403 });
  const auth = await authorize(request, (await context.params).id);
  if (!auth) return new NextResponse(null, { status: 404 });
  const body = await request.json().catch(() => null);
  const capacity = body?.capacity;
  const closes = new Date(typeof body?.registrationClosesAt === "string" ? body.registrationClosesAt : "");
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 100000 || !Number.isFinite(closes.getTime()) || closes.getTime() <= Date.now()) return NextResponse.json({ code: "INVALID_CONFIG" }, { status: 400 });
  const result = await withDbTransaction(async session => {
    const event = await EventDB.findOneAndUpdate({ _id: auth.eventId, organizationId: auth.scope.organizationId, archivedAt: null }, { $inc: { guestQuotaGuard: 1 } }, { session, new: true });
    if (!event || !event.billingGrant || capacity > event.billingGrant.peoplePerEvent || (event.rsvpDeadline && closes > event.rsvpDeadline)) return null;
    const existing = await EventTicketConfigDB.findOne({ eventId: auth.eventId }).session(session);
    if (existing && capacity < existing.allocated) return null;
    const lotTotals = await EventTicketLotDB.aggregate<{ capacity: number; lastEnd: Date }>([{ $match: { eventId: auth.eventId, organizationId: auth.scope.organizationId } }, { $group: { _id: null, capacity: { $sum: "$capacity" }, lastEnd: { $max: "$endsAt" } } }]).session(session);
    if (lotTotals[0] && (capacity < lotTotals[0].capacity || closes < lotTotals[0].lastEnd)) return null;
    if (event.guests?.length || await RSVPDB.exists({ eventId: auth.eventId }).session(session)) return null;
    // Activation remains prohibited until all legacy RSVP entry points are isolated.
    return EventTicketConfigDB.findOneAndUpdate({ eventId: auth.eventId }, { $set: { capacity, registrationClosesAt: closes, enabled: false }, $setOnInsert: { allocated: 0 } }, { upsert: true, new: true, session, runValidators: true });
  });
  if (!result) return NextResponse.json({ code: "CONFIG_CONFLICT" }, { status: 409 });
  return NextResponse.json({ config: result }, { headers: { "Cache-Control": "no-store" } });
}
