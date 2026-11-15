import dbConnect from "@/lib/mongodb";
import { getGuestSessionPhone, guestAuthorizationError, createGuestSessionToken, setGuestSessionCookie } from "@/lib/guest-auth";
import { normalizePhone, PhoneSchema } from "@/lib/phone";
import { isValidInvitationToken } from "@/lib/invitation-token";
import { recordRSVPChanges } from "@/lib/rsvp-change-notification";
import { sendDeclinedFollowUp } from "@/lib/email-scheduler";
import EventDB from "@/models/EventDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const RSVPStatusSchema = z.enum(["confirmed", "maybe", "declined"]);
const CompanionCountSchema = z
  .number()
  .int()
  .min(0)
  .refine(Number.isSafeInteger, {
    error: "Informe uma quantidade válida de acompanhantes",
  });
const CreateRSVPSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: PhoneSchema.optional(),
  status: RSVPStatusSchema,
  companionCount: CompanionCountSchema.default(0),
  invitationToken: z.string().optional(),
});
const UpdateRSVPSchema = z.object({
  status: RSVPStatusSchema,
  companionCount: CompanionCountSchema.optional(),
});

type RouteContext = { params: Promise<{ eventId: string }> };

async function findOpenEvent(eventId: string) {
  await dbConnect();
  const event = await EventDB.findById(eventId);
  if (!event) {
    return { error: NextResponse.json({ message: "Evento não encontrado" }, { status: 404 }) };
  }
  if (event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) {
    return { error: NextResponse.json({ message: "O prazo de confirmação foi encerrado" }, { status: 410 }) };
  }
  return { event };
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { eventId } = await params;
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = CreateRSVPSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira nome, telefone e resposta", issues: result.error.issues },
      { status: 400 },
    );
  }

  const sessionPhone = getGuestSessionPhone(request);
  if (!sessionPhone && (!result.data.name || !result.data.phone)) {
    return NextResponse.json(
      { message: "Informe seu nome e telefone" },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const event = await EventDB.findById(eventId);
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }
    if (!isValidInvitationToken(eventId, result.data.invitationToken)) {
      return NextResponse.json(
        { message: "Use o link de convite enviado pelo organizador" },
        { status: 403 },
      );
    }
    if (event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) {
      return NextResponse.json({ message: "O prazo de confirmação foi encerrado" }, { status: 410 });
    }
    const phone = sessionPhone
      ? normalizePhone(sessionPhone)
      : result.data.phone!;
    const companionCount =
      event.allowCompanions && result.data.status === "confirmed"
        ? result.data.companionCount
        : 0;
    if (
      event.maxCompanionsPerGuest != null &&
      companionCount > event.maxCompanionsPerGuest
    ) {
      return NextResponse.json(
        {
          message: `O limite deste evento é de ${event.maxCompanionsPerGuest} acompanhante(s) por convidado.`,
        },
        { status: 400 },
      );
    }
    const existing = await RSVPDB.findOne({
      eventId: event._id,
      phone,
    });
    if (
      existing &&
      existing.status !== "pending" &&
      event.allowRsvpChanges === false
    ) {
      return NextResponse.json(
        { message: "As alterações de confirmação estão desativadas para este evento" },
        { status: 403 },
      );
    }
    let name = result.data.name ?? "";
    if (sessionPhone) {
      const account = await GuestAccountDB.findOne({ phone }).select("name");
      if (!account) {
        return NextResponse.json(
          { message: "Não encontramos sua conta de convidado. Entre novamente." },
          { status: 404 },
        );
      }
      name = account.name.trim() || "Convidado";
    } else {
      await GuestAccountDB.findOneAndUpdate(
        { phone },
        { $set: { name } },
        { upsert: true, runValidators: true },
      );
    }
    const guestToken = createGuestSessionToken(phone);

    const response = existing
      ? await RSVPDB.findByIdAndUpdate(
          existing._id,
          {
            name,
            status: result.data.status,
            companionCount,
          },
          { new: true, runValidators: true },
        )
      : await RSVPDB.create({
          eventId: event._id,
          name,
          phone,
          status: result.data.status,
          companionCount,
        });
    if (!response) {
      return NextResponse.json(
        { message: "Não foi possível registrar sua resposta" },
        { status: 500 },
      );
    }

    if (existing) {
      await recordRSVPChanges({
        eventId: event._id,
        guestName: name,
        phone,
        changes: [
          ...(existing.name !== name
            ? [{ field: "name" as const, from: existing.name, to: name }]
            : []),
          ...(existing.status !== response.status
            ? [{
                field: "status" as const,
                from: existing.status,
                to: response.status,
              }]
            : []),
          ...(existing.companionCount !== companionCount
            ? [{
                field: "companionCount" as const,
                from: existing.companionCount,
                to: companionCount,
              }]
            : []),
        ],
      });
    }

    if (response.status === "declined") {
      try {
        await sendDeclinedFollowUp({
          eventId: String(event._id),
          phone,
          guestName: name,
        });
      } catch (error) {
        console.error("Erro ao enviar e-mail de acompanhamento (não vai):", error);
      }
    }

    const responseJson = NextResponse.json(
      { message: "Resposta registrada", responseId: String(response._id) },
      { status: existing ? 200 : 201 },
    );
    setGuestSessionCookie(responseJson, guestToken);
    return responseJson;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        { message: "Este telefone já respondeu ao evento. Use a página de presença para alterar a resposta." },
        { status: 409 },
      );
    }
    console.error("Erro ao salvar confirmação:", error);
    return NextResponse.json(
      { message: "Não foi possível registrar sua resposta" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const { eventId } = await params;
  const phoneFromSession = getGuestSessionPhone(request);
  if (!phoneFromSession) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = UpdateRSVPSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira telefone e resposta", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    const { event, error } = await findOpenEvent(eventId);
    if (error) return error;
    const phone = normalizePhone(phoneFromSession);
    const existing = await RSVPDB.findOne({
      eventId: event._id,
      phone,
    }).select("name phone status companionCount");
    if (event.allowRsvpChanges === false && existing?.status !== "pending") {
      return NextResponse.json(
        { message: "As alterações de confirmação estão desativadas para este evento" },
        { status: 403 },
      );
    }

    const update: { status: string; companionCount?: number } = {
      status: result.data.status,
    };
    if (!event.allowCompanions) {
      update.companionCount = 0;
    } else if (result.data.status !== "confirmed") {
      update.companionCount = 0;
    } else if (
      result.data.companionCount !== undefined
    ) {
      update.companionCount = result.data.companionCount;
    }
    if (
      event.maxCompanionsPerGuest != null &&
      (update.companionCount ?? existing?.companionCount ?? 0) >
        event.maxCompanionsPerGuest
    ) {
      return NextResponse.json(
        {
          message: `O limite deste evento é de ${event.maxCompanionsPerGuest} acompanhante(s) por convidado.`,
        },
        { status: 400 },
      );
    }

    const response = await RSVPDB.findOneAndUpdate(
      {
        eventId: event._id,
        phone,
      },
      update,
      { new: true, runValidators: true },
    );
    if (!response) {
      return NextResponse.json(
        { message: "Não encontramos uma resposta com este telefone para o evento" },
        { status: 404 },
      );
    }
    if (existing) {
      await recordRSVPChanges({
        eventId: event._id,
        guestName: response.name,
        phone,
        changes: [
          ...(existing.status !== response.status
            ? [{
                field: "status" as const,
                from: existing.status,
                to: response.status,
              }]
            : []),
          ...(existing.companionCount !== response.companionCount
            ? [{
                field: "companionCount" as const,
                from: existing.companionCount,
                to: response.companionCount,
              }]
            : []),
        ],
      });
    }

    if (response.status === "declined") {
      try {
        await sendDeclinedFollowUp({
          eventId: String(event._id),
          phone,
          guestName: response.name,
        });
      } catch (error) {
        console.error("Erro ao enviar e-mail de acompanhamento (não vai):", error);
      }
    }

    return NextResponse.json({ message: "Resposta atualizada" });
  } catch (error) {
    console.error("Erro ao atualizar confirmação:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar sua resposta" },
      { status: 500 },
    );
  }
}
