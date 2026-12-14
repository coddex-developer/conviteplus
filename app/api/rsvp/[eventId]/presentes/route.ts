import { withDbTransaction } from "@/lib/db-transaction";
import { lockGuestForWrite } from "@/lib/privacy/guard";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { confirmationDeadlinePassed } from "@/lib/invitation-visibility";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import { giftIdSchema, hasAvailableGift, readGiftList } from "@/lib/gift-list";
import { getGuestSessionIdentity } from "@/lib/guest-auth";
import { invitationMayUseEmail, resolveInvitation } from "@/lib/individual-invitations";
import EventDB from "@/models/EventDB";
import GiftItemDB from "@/models/GiftItemDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";
import { BillingError, isEventPublicationActive, requireGuestCapacity } from "@/lib/billing";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { recordRSVPChanges } from "@/lib/rsvp-change-notification";
import { sendGiftReservationEmail } from "@/lib/gift-reservation-email";

const headers = { "Cache-Control": "private, no-store" };
const bodySchema = z.object({ id: giftIdSchema, action: z.enum(["reserve", "release"]) }).strict();
type Context = { params: Promise<{ eventId: string }> };

async function giftAccess(request: NextRequest, eventId: string) {
  const token = request.headers.get("X-Invitation-Token");
  const identity = await getGuestSessionIdentity(request);
  const dashboardAccess = !token && Boolean(identity);
  const invitation = dashboardAccess ? { kind: "legacy" as const } : await resolveInvitation(eventId, token);
  if (!invitation) return null;
  await dbConnect();
  const event = await EventDB.findOne({ _id: eventId, archivedAt: null, published: true })
    .select("organizationId billingGrant published invitationPublished rsvpDeadline")
    .lean();
  if (!event || confirmationDeadlinePassed(event.rsvpDeadline) || !(await isEventPublicationActive(event)) ||
    invitationDesignForClient(event.invitationPublished)?.giftsEnabled !== true) return null;
  if (!identity) return {};
  const account = await GuestAccountDB.findOne({ _id: identity.accountId, emailVerified: true }).select("email name").lean();
  if (!account?.email || !invitationMayUseEmail(invitation, account.email)) return dashboardAccess ? null : {};
  const response = await RSVPDB.findOne({
    eventId, accountId: account._id, ...(invitation.kind === "individual" ? { _id: invitation.guestId } : {}),
    status: { $in: ["confirmed", "maybe", "declined"] },
  }).select("name").lean();
  return response ? { accountId: String(account._id), name: response.name || account.name || "Convidado", organizationId: event.organizationId } : dashboardAccess ? null : {};
}

async function handleGET(request: NextRequest, { params }: Context) {
  try {
    const { eventId } = await params;
    const access = await giftAccess(request, eventId);
    if (!access) return NextResponse.json({ message: "Convite indisponível." }, { status: 404, headers });
    return NextResponse.json({ items: await readGiftList(eventId, access.accountId), canReserve: Boolean(access.accountId) }, { headers });
  } catch {
    return NextResponse.json({ message: "Não foi possível consultar os presentes." }, { status: 500, headers });
  }
}

async function handlePOST(request: NextRequest, { params }: Context) {
  try {
    const { eventId } = await params;
    const access = await giftAccess(request, eventId);
    if (!access) return NextResponse.json({ message: "Convite indisponível." }, { status: 404, headers });
    if (!access.accountId) return NextResponse.json({ message: "Responda ao convite com seu e-mail verificado para reservar." }, { status: 403, headers });
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Presente inválido." }, { status: 400, headers });
    const target = { eventId, _id: parsed.data.id, kind: { $ne: "pix" as const } };
    const gift = await withDbTransaction(async session => {
      if (!await lockGuestForWrite(access.accountId!, session)) return null;
      await requireGuestCapacity(eventId, session, 0);
      return parsed.data.action === "reserve"
      ? await GiftItemDB.findOneAndUpdate({ ...target, "reservations.accountId": { $ne: access.accountId }, $expr: hasAvailableGift },
        { $push: { reservations: { accountId: access.accountId, guestName: access.name } } }, { session })
      : await GiftItemDB.findOneAndUpdate({ ...target, "reservations.accountId": access.accountId }, { $pull: { reservations: { accountId: access.accountId } } }, { session });
    });
    if (!gift) return NextResponse.json({ message: "O presente já mudou de disponibilidade. Consulte a lista atualizada." }, { status: 409, headers });
    if (access.organizationId) {
      try {
        await recordRSVPChanges({
          accountId: access.accountId, eventId, guestName: access.name, phone: "",
          changes: [{ field: parsed.data.action === "reserve" ? "giftReserved" : "giftReleased", from: "—", to: gift.name }],
        });
      } catch { logApiError("/api/rsvp/[eventId]/presentes"); }
      await sendGiftReservationEmail({ eventId, guestName: access.name, giftName: gift.name, action: parsed.data.action });
    }
    return NextResponse.json({ items: await readGiftList(eventId, access.accountId), canReserve: true }, { headers });
  } catch (error) {
    if (error instanceof BillingError) return NextResponse.json({ message: "Convite indisponível." }, { status: 409, headers });
    return NextResponse.json({ message: "Não foi possível atualizar a reserva." }, { status: 500, headers });
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/rsvp/[eventId]/presentes",
  kind: "capability",
  body: { type: "none" },
  origin: "none",
  rate: { limit: 60, seconds: 60 }
}, handleGET);

export const POST = withApiContract({
  method: "POST",
  route: "/api/rsvp/[eventId]/presentes",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "json", maxBytes: 1024 },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handlePOST);
