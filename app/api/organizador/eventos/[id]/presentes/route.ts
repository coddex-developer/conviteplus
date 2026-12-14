import { authorizeOrganizerEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { literalSearch } from "@/features/events/domain/organizer-list-query";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { giftIdSchema, giftInput, hasAvailableGift } from "@/lib/gift-list";
import EventDB from "@/models/EventDB";
import GiftItemDB from "@/models/GiftItemDB";
import RSVPDB from "@/models/RSVPDB";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { BillingError, requireGuestCapacity } from "@/lib/billing";
import { invitationDesignForClient } from "@/lib/invitation-design";

const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), gift: giftInput }).strict(),
  z.object({ action: z.literal("edit"), id: giftIdSchema, gift: giftInput }).strict(),
  z.object({ action: z.literal("reorder"), id: giftIdSchema, order: z.number().int().min(0).max(100) }).strict(),
  z.object({ action: z.literal("receive"), id: giftIdSchema, reservationId: giftIdSchema.optional() }).strict(),
  z.object({ action: z.literal("reserveForGuest"), id: giftIdSchema, guestId: giftIdSchema }).strict(),
  z.object({ action: z.literal("releaseAssisted"), id: giftIdSchema, reservationId: giftIdSchema }).strict(),
  z.object({ action: z.literal("remove"), id: giftIdSchema }).strict(),
]);

async function handlePOST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    const parsed = changeSchema.safeParse(await request.json().catch(() => null));
    if (!giftIdSchema.safeParse(id).success || !parsed.success) return NextResponse.json({ message: "Confira os dados do presente." }, { status: 400 });
    const event = await EventDB.exists({ _id: id, organizationId: scope.organizationId, archivedAt: null });
    if (!event) return NextResponse.json({ message: "Evento ativo não encontrado." }, { status: 404 });
    const change = parsed.data;
    if (change.action === "reserveForGuest" || change.action === "releaseAssisted") {
      const saved = await withDbTransaction(async session => {
        await requireGuestCapacity(id, session, 0);
        const active = await EventDB.findOne({ _id: id, organizationId: scope.organizationId, archivedAt: null }).select("invitationPublished").session(session).lean();
        if (!active) return false;
        const target = { eventId: id, _id: change.id, kind: { $ne: "pix" as const } };
        if (change.action === "reserveForGuest") {
          if (invitationDesignForClient(active.invitationPublished)?.giftsEnabled !== true) return false;
          const guest = await RSVPDB.findOne({ _id: change.guestId, eventId: id, accountId: null, status: { $ne: "declined" } }).session(session);
          if (!guest) return false;
          const gift = await GiftItemDB.findOneAndUpdate({ ...target, "reservations.guestId": { $ne: guest._id }, $expr: hasAvailableGift },
            { $push: { reservations: { guestId: guest._id, accountId: null, guestName: guest.name, assisted: true, reservedAt: new Date() } } }, { session });
          if (!gift) return false;
        } else {
          const gift = await GiftItemDB.findOneAndUpdate({ ...target, reservations: { $elemMatch: { _id: change.reservationId, assisted: true, accountId: null } } },
            { $pull: { reservations: { _id: change.reservationId } } }, { session });
          if (!gift) return false;
        }
        await recordAudit({ actorId: scope.userId, organizationId: scope.organizationId, role: "organizer", resourceId: change.id, action: change.action === "reserveForGuest" ? "gift.assisted_reserve" : "gift.assisted_release" }, session);
        return true;
      });
      return saved ? NextResponse.json({ saved: true }) : NextResponse.json({ message: "Convidado ou presente indisponível. Atualize a lista." }, { status: 409 });
    }
    if (change.action === "add") {
      if (await GiftItemDB.countDocuments({ eventId: id }) >= 100) return NextResponse.json({ message: "A lista comporta até 100 itens." }, { status: 409 });
      await GiftItemDB.create({ eventId: id, ...change.gift, order: await GiftItemDB.countDocuments({ eventId: id }) });
      return NextResponse.json({ saved: true }, { status: 201 });
    }
    if (change.action === "edit") {
      const current = await GiftItemDB.findOne({ eventId: id, _id: change.id })
        .select("received reservations kind").lean();
      if (!current) return NextResponse.json({ message: "Presente não encontrado." }, { status: 404 });
      const reserved = current.reservations?.length ?? 0;
      if ((current.kind ?? "physical") !== change.gift.kind) return NextResponse.json({ message: "Não é possível alterar o tipo de um presente. Crie um novo item." }, { status: 409 });
      if (change.gift.quantity < current.received + reserved) {
        return NextResponse.json({
          message: `A quantidade não pode ser menor que ${current.received + reserved}, já reservado(s) ou recebido(s).`,
        }, { status: 409 });
      }
      const result = await GiftItemDB.findOneAndUpdate(
        { eventId: id, _id: change.id, $expr: { $lte: [{ $add: ["$received", { $size: "$reservations" }] }, change.gift.quantity] } },
        { $set: change.gift },
        { new: true, runValidators: true },
      );
      return result ? NextResponse.json({ saved: true }) : NextResponse.json({ message: "A disponibilidade mudou. Atualize a lista." }, { status: 409 });
    }
    if (change.action === "reorder") {
      const target = await GiftItemDB.findOne({ eventId: id, _id: change.id }).select("_id order").lean();
      if (!target) return NextResponse.json({ message: "Presente não encontrado." }, { status: 404 });
      const adjacent = await GiftItemDB.find({ eventId: id, _id: { $ne: target._id } }).sort({ order: 1, _id: 1 }).lean();
      adjacent.splice(change.order, 0, target);
      await GiftItemDB.bulkWrite(adjacent.map((item, index) => ({
        updateOne: {
          filter: { eventId: id, _id: item._id },
          update: { $set: { order: index } },
        },
      })));
      return NextResponse.json({ saved: true });
    }
    const target = { eventId: id, _id: change.id, ...(change.action === "receive" ? { kind: { $ne: "pix" as const } } : {}) };
    const result = change.action === "remove"
      ? await GiftItemDB.findOneAndDelete({ ...target, received: 0, reservations: { $size: 0 } })
      : change.reservationId
        ? await withDbTransaction(async session => {
            const reservation = (await GiftItemDB.findOne({ ...target, "reservations._id": change.reservationId }).select("reservations").session(session).lean())
              ?.reservations.find(item => String(item._id) === change.reservationId);
            return reservation && await GiftItemDB.findOneAndUpdate({ ...target, "reservations._id": change.reservationId },
              { $inc: { received: 1 }, $pull: { reservations: { _id: change.reservationId } }, $push: { receivedFrom: reservation } }, { session });
          })
        : await GiftItemDB.findOneAndUpdate({ ...target, $expr: hasAvailableGift }, { $inc: { received: 1 } });
    return result ? NextResponse.json({ saved: true }) : NextResponse.json({ message: "O estado do presente mudou. Atualize a lista." }, { status: 409 });
  } catch (error) {
    if (error instanceof BillingError) return NextResponse.json({ message: error.message }, { status: error.status });
    return NextResponse.json({ message: "Não foi possível atualizar a lista de presentes." }, { status: 500 });
  }
}

async function handleGET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const headers = { "Cache-Control": "private, no-store" };
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    if (!giftIdSchema.safeParse(id).success || !await EventDB.exists({ _id: id, organizationId: scope.organizationId, archivedAt: null, ticketingMode: { $ne: true } })) return NextResponse.json({ message: "Evento não encontrado." }, { status: 404, headers });
    const query = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
    const rows = await RSVPDB.find({ eventId: id, accountId: null, status: { $ne: "declined" }, ...(query ? { name: { $regex: literalSearch(query), $options: "i" } } : {}) }).select("_id name").sort({ name: 1, _id: 1 }).limit(30).lean();
    return NextResponse.json({ guests: rows.map(row => ({ id: String(row._id), name: row.name })) }, { headers });
  } catch {
    return NextResponse.json({ message: "Não foi possível consultar os convidados." }, { status: 500, headers });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/presentes", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "none" }, origin: "none",
  rate: { limit: 60, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/presentes", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "json", maxBytes: 32768 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
