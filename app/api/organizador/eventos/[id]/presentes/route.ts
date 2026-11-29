import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { giftIdSchema, giftInput, hasAvailableGift } from "@/lib/gift-list";
import EventDB from "@/models/EventDB";
import GiftItemDB from "@/models/GiftItemDB";

const changeSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), gift: giftInput }).strict(),
  z.object({ action: z.literal("receive"), id: giftIdSchema, reservationId: giftIdSchema.optional() }).strict(),
  z.object({ action: z.literal("remove"), id: giftIdSchema }).strict(),
]);

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
      await GiftItemDB.create({ eventId: id, ...change.gift });
      return NextResponse.json({ saved: true }, { status: 201 });
    }
    const target = { eventId: id, _id: change.id };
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
