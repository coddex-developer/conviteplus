import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import { withDbTransaction } from "@/lib/db-transaction";
import { EventPlanLimitError, requireGuestCapacity } from "@/lib/billing";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

type RouteContext = { params: Promise<{ id: string }> };
const DecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
});

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "Notificação inválida" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }
  const result = DecisionSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ message: "Decisão inválida" }, { status: 400 });
  }

  try {
    await dbConnect();
    // O painel administrativo só recebe avisos de eventos legados sem organização.
    const legacyEventIds = await EventDB.distinct("_id", { organizationId: null });
    const adminEventScope = { eventId: { $in: legacyEventIds } };
    const application = await ParticipationRequestDB.findOne({ _id: id, ...adminEventScope });
    if (!application) {
      return NextResponse.json({ message: "Pedido não encontrado" }, { status: 404 });
    }
    if (application.status !== "pending") {
      return NextResponse.json(
        { message: "Este pedido já foi analisado" },
        { status: 409 },
      );
    }

    if (result.data.decision === "approved") {
      const event = await EventDB.findOne({ _id: application.eventId, organizationId: null, archivedAt: null }).select(
        "allowCompanions rsvpDeadline",
      );
      if (!event) {
        return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
      }
      if (event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) {
        return NextResponse.json(
          { message: "O prazo de confirmação deste evento foi encerrado" },
          { status: 410 },
        );
      }

      if (!application.accountId && !application.phone) {
        return NextResponse.json(
          { message: "O pedido não tem um convidado vinculado." },
          { status: 409 },
        );
      }
      const guest = { eventId: application.eventId, ...(application.accountId
        ? { accountId: application.accountId } : { accountId: null, phone: application.phone }) };
      await withDbTransaction(async (session) => {
        if (!(await RSVPDB.exists(guest).session(session))) await requireGuestCapacity(application.eventId, session, 1);
        await RSVPDB.updateOne(guest, { $setOnInsert: {
          name: application.guestName,
          ...(application.accountId ? { phone: application.phone } : {}),
          status: "pending", companionCount: 0,
        } }, { session, upsert: true, runValidators: true });
      });
    }

    application.status = result.data.decision;
    application.adminReadAt = new Date();
    application.guestReadAt = null;
    application.guestDismissedAt = null;
    await application.save();
    return NextResponse.json({
      message:
        result.data.decision === "approved"
          ? "Pedido aprovado; o convidado já pode responder ao evento"
          : "Pedido recusado",
      status: application.status,
    });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    console.error("Erro ao decidir pedido de participação:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar o pedido" },
      { status: 500 },
    );
  }
}
