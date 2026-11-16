import dbConnect from "@/lib/mongodb";
import {
  createGuestSessionToken,
  getGuestSessionIdentity,
  guestAuthorizationError,
  setGuestSessionCookie,
} from "@/lib/guest-auth";
import { normalizeOtpEmail, verifyOtp } from "@/lib/guest-otp";
import { backfillGuestAccountRecords } from "@/lib/guest-account";
import { sendGuestWelcomeEmail } from "@/lib/guest-email";
import { PhoneSchema } from "@/lib/phone";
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
  email: z.string().trim().max(254).optional(),
  code: z.string().trim().regex(/^\d{6}$/).optional(),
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

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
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
      { message: "Confira os dados e a resposta", issues: result.error.issues },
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

  const identity = getGuestSessionIdentity(request);
  let account: {
    _id: mongoose.Types.ObjectId;
    phone?: string | null;
    name?: string;
    email?: string | null;
    emailVerified?: boolean;
    migratedAt?: Date | null;
    save: () => Promise<unknown>;
  } | null = null;
  let accountCreated = false;

  if (identity?.accountId || identity?.phone) {
    account = identity.accountId
      ? await GuestAccountDB.findById(identity.accountId)
      : await GuestAccountDB.findOne({ phone: identity.phone });
    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }
  } else {
    const email = normalizeOtpEmail(result.data.email ?? "");
    if (!email || !result.data.code) {
      return NextResponse.json(
        { message: "Informe seu e-mail e o código recebido" },
        { status: 400 },
      );
    }
    const verification = await verifyOtp(email, "rsvp", result.data.code);
    if (!verification.ok) {
      return NextResponse.json({ message: verification.message }, { status: 401 });
    }
    account = await GuestAccountDB.findOne({ email });
    if (!account) {
      account = await GuestAccountDB.create({
        name: "",
        email,
        emailVerified: true,
        migratedAt: new Date(),
      });
      accountCreated = true;
    } else if (account.emailVerified !== true) {
      account.emailVerified = true;
      if (!account.migratedAt) account.migratedAt = new Date();
      await account.save();
    }
  }

  if (!account) {
    return NextResponse.json(
      { message: "Conta de convidado não encontrada" },
      { status: 404 },
    );
  }

  const accountId = String(account._id);
  const phone = account.phone ?? null;
  const name = (result.data.name?.trim() || account.name?.trim() || "Convidado").slice(0, 100);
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

  if (result.data.name?.trim() && account.name?.trim() !== name) {
    account.name = name;
    await account.save();
  }

  const existing = await RSVPDB.findOne({
    eventId: event._id,
    ...(phone ? { $or: [{ accountId }, { phone }] } : { accountId }),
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

    const response = existing
      ? await RSVPDB.findByIdAndUpdate(
          existing._id,
          {
            name,
            accountId,
            phone,
            status: result.data.status,
            companionCount,
          },
          { new: true, runValidators: true },
        )
      : await RSVPDB.create({
          eventId: event._id,
          accountId,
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

    await backfillGuestAccountRecords(accountId, phone);

    if (accountCreated && account.email) {
      await sendGuestWelcomeEmail({ email: account.email, name });
    }

    if (existing) {
      await recordRSVPChanges({
        eventId: event._id,
        guestName: name,
        phone: phone ?? "",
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
          phone: phone ?? "",
          accountId,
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
    setGuestSessionCookie(
      responseJson,
      createGuestSessionToken(accountId, phone, account.email),
    );
    return responseJson;
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json(
        { message: "Sua resposta para este evento já foi registrada." },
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
  const identity = getGuestSessionIdentity(request);
  if (!identity) {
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
    const accountId = identity.accountId ?? null;
    const phone = identity.phone ?? null;
    const lookup =
      accountId && phone
        ? { $or: [{ accountId }, { phone }] }
        : accountId
          ? { accountId }
          : { phone };
    const existing = await RSVPDB.findOne({
      eventId: event._id,
      ...lookup,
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
        ...lookup,
      },
      {
        ...update,
        ...(accountId ? { accountId } : {}),
        ...(phone ? { phone } : {}),
      },
      { new: true, runValidators: true },
    );
    if (!response) {
      return NextResponse.json(
        { message: "Não encontramos uma resposta sua para o evento" },
        { status: 404 },
      );
    }
    if (existing) {
      await recordRSVPChanges({
        eventId: event._id,
        guestName: response.name,
        phone: phone ?? "",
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
          phone: phone ?? "",
          accountId: accountId ?? undefined,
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
