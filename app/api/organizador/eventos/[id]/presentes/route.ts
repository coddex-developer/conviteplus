import { withApiContract } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { giftIdSchema, giftInput, hasAvailableGift } from "@/lib/gift-list";
import EventDB from "@/models/EventDB";
import GiftItemDB from "@/models/GiftItemDB";

const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), gift: giftInput }).strict(),
  z.object({ action: z.literal("edit"), id: giftIdSchema, gift: giftInput }).strict(),
  z.object({ action: z.literal("reorder"), id: giftIdSchema, order: z.number().int().min(0).max(100) }).strict(),
  z.object({ action: z.literal("receive"), id: giftIdSchema, reservationId: giftIdSchema.optional() }).strict(),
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
        { eventId: id, _id: change.id },
        { $set: change.gift },
        { new: true, runValidators: true },
      );
      return result ? NextResponse.json({ saved: true }) : NextResponse.json({ message: "Presente não encontrado." }, { status: 404 });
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
    const reservation = change.action === "receive" && change.reservationId
      ? (await GiftItemDB.findOne({ ...target, "reservations._id": change.reservationId }).select("reservations").lean())
        ?.reservations.find((item) => String(item._id) === change.reservationId) : undefined;
    const result = change.action === "remove"
      ? await GiftItemDB.findOneAndDelete({ ...target, received: 0, reservations: { $size: 0 } })
      : change.reservationId
        ? reservation && await GiftItemDB.findOneAndUpdate({ ...target, "reservations._id": change.reservationId },
          { $inc: { received: 1 }, $pull: { reservations: { _id: change.reservationId } }, $push: { receivedFrom: reservation } })
        : await GiftItemDB.findOneAndUpdate({ ...target, $expr: hasAvailableGift }, { $inc: { received: 1 } });
    return result ? NextResponse.json({ saved: true }) : NextResponse.json({ message: "O estado do presente mudou. Atualize a lista." }, { status: 409 });
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar a lista de presentes." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/presentes", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 32768 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
