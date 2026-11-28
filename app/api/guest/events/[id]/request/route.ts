import { getGuestSessionIdentity, guestAuthorizationError } from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

type RouteContext = { params: Promise<{ id: string }> };
const RequestSchema = z.object({
  name: z.string().trim().min(2).max(100),
});

export async function POST(request: NextRequest, { params }: RouteContext) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }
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
      EventDB.findOne({ _id: id, published: { $ne: false } }).select("allowOpenList rsvpDeadline"),
      RSVPDB.exists({ eventId: id, accountId }),
      GuestAccountDB.findById(accountId).select("phone emailVerified").lean(),
    ]);
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }
    if (event.allowOpenList === false) {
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

    const application = priorRequest
      ? await ParticipationRequestDB.findOneAndUpdate(
          { _id: priorRequest._id, accountId, status: "rejected" },
          {
            guestName: result.data.name,
            status: "pending",
          },
          { new: true },
        )
      : await ParticipationRequestDB.create({
          eventId: id,
          accountId,
          phone: account.phone ?? null,
          guestName: result.data.name,
          status: "pending",
        });
    if (!application) {
      return NextResponse.json({ message: "Seu pedido já foi atualizado. Recarregue a página." }, { status: 409 });
    }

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
    console.error("Erro ao solicitar participação no evento:", error);
    return NextResponse.json(
      { message: "Não foi possível enviar o pedido de participação" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }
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
  } catch (error) {
    console.error("Erro ao cancelar pedido de participação:", error);
    return NextResponse.json(
      { message: "Não foi possível cancelar seu pedido" },
      { status: 500 },
    );
  }
}
