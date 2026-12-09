import { lockGuestForWrite } from "@/lib/privacy/guard";
import { withDbTransaction } from "@/lib/db-transaction";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";
import { isEventPublicationActive } from "@/lib/billing";

type RouteContext = { params: Promise<{ id: string }> };
const RequestSchema = z.object({
  name: z.string().trim().min(2).max(100),
}).strict();

async function handlePOST(request: NextRequest, { params }: RouteContext) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const { accountId } = identity;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }
  const result = RequestSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ message: "Informe seu nome completo" }, { status: 400 });
  }

  try {
    await dbConnect();
    const [event, existingResponse, account] = await Promise.all([
      EventDB.findOne({ _id: id, published: true, archivedAt: null }).select("organizationId billingGrant published allowOpenList rsvpDeadline ticketingMode"),
      RSVPDB.exists({ eventId: id, accountId }),
      GuestAccountDB.findById(accountId).select("phone emailVerified").lean(),
    ]);
    if (!event || !(await isEventPublicationActive(event))) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }
    if (event.ticketingMode || event.allowOpenList === false) {
      return NextResponse.json(
        { message: "Este evento não está recebendo pedidos de participação" },
        { status: 403 },
      );
    }
    if (event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) {
      return NextResponse.json({ message: "O prazo de confirmação foi encerrado" }, { status: 410 });
    }
    if (existingResponse) {
      return NextResponse.json(
        { message: "Você já está na lista deste evento. Gerencie sua resposta no dashboard." },
        { status: 409 },
      );
    }
    if (!account) {
      return NextResponse.json({ message: "Conta de convidado não encontrada" }, { status: 404 });
    }

    if (account.emailVerified !== true) {
      return NextResponse.json({ message: "Verifique seu e-mail para solicitar participação" }, { status: 403 });
    }

    const priorRequest = await ParticipationRequestDB.findOne({ eventId: id, accountId });
    if (priorRequest?.status === "pending") {
      return NextResponse.json(
        { message: "Seu pedido já está aguardando aprovação do organizador" },
        { status: 409 },
      );
    }
    if (priorRequest?.status === "approved") {
      return NextResponse.json(
        { message: "Seu pedido para este evento já foi aprovado" },
        { status: 409 },
      );
    }

    const application = await withDbTransaction(async session => {
      if (!await lockGuestForWrite(accountId, session)) return null;
      return priorRequest
      ? await ParticipationRequestDB.findOneAndUpdate(
          { _id: priorRequest._id, accountId, status: "rejected" },
          {
            guestName: result.data.name,
            status: "pending",
            requestedAt: new Date(),
            adminReadAt: null,
            adminDismissedAt: null,
            guestReadAt: null,
            guestDismissedAt: null,
          },
          { new: true, session },
        )
      : await new ParticipationRequestDB({
          eventId: id,
          accountId,
          phone: account.phone ?? null,
          guestName: result.data.name,
          status: "pending",
          requestedAt: new Date(),
        }).save({ session });
    });
    if (!application) {
      return NextResponse.json({ message: "Seu pedido já foi atualizado. Recarregue a página." }, { status: 409 });
    }

    flushNotificationDeliveriesSoon({ eventId: id });

    return NextResponse.json(
      {
        message:
          "Pedido enviado. O organizador receberá a notificação no dashboard.",
        notificationCreated: true,
      },
      { status: 201 },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        { message: "Seu pedido para este evento já está registrado" },
        { status: 409 },
      );
    }
    logApiError("/api/guest/events/[id]/request");
    return NextResponse.json(
      { message: "Não foi possível enviar o pedido de participação" },
      { status: 500 },
    );
  }
}

async function handleDELETE(request: NextRequest, { params }: RouteContext) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();
  const { accountId } = identity;
  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  try {
    await dbConnect();
    const result = await ParticipationRequestDB.deleteOne({
      eventId: id,
      accountId,
      status: "pending",
    });
    if (result.deletedCount === 0) {
      const participationRequest = await ParticipationRequestDB.findOne({
        eventId: id,
        accountId,
      }).select("status");
      if (!participationRequest) {
        return NextResponse.json(
          { message: "Não encontramos um pedido pendente para cancelar" },
          { status: 404 },
        );
      }
      return NextResponse.json(
        {
          message:
            participationRequest.status === "approved"
              ? "Este pedido já foi aprovado e não pode mais ser cancelado por aqui"
              : "Este pedido já não está pendente",
        },
        { status: 409 },
      );
    }

    return NextResponse.json({ message: "Pedido de participação cancelado" });
  } catch {
    logApiError("/api/guest/events/[id]/request");
    return NextResponse.json(
      { message: "Não foi possível cancelar seu pedido" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/events/[id]/request",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "json", maxBytes: 2048 },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handlePOST);

export const DELETE = withApiContract({
  method: "DELETE",
  route: "/api/guest/events/[id]/request",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "none" },
  origin: "same-origin",
  rate: { limit: 30, seconds: 60 }
}, handleDELETE);
import { flushNotificationDeliveriesSoon } from "@/lib/notification-center/flush";
