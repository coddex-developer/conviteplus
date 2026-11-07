import {
  clearGuestSessionCookie,
  createGuestSessionToken,
  getGuestSessionPhone,
  guestAuthorizationError,
  setGuestSessionCookie,
} from "@/lib/guest-auth";
import { normalizePhone, PhoneSchema } from "@/lib/phone";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import RSVPDB from "@/models/RSVPDB";
import { recordRSVPChanges } from "@/lib/rsvp-change-notification";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const UpdateAccountSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    phone: PhoneSchema,
  })
  .strict();

class AccountNotFoundError extends Error {}
class PhoneInUseError extends Error {}

function transactionsUnavailable(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string" &&
    /transaction numbers are only allowed|transactions are not supported/i.test(
      error.message,
    )
  );
}

export async function PATCH(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const sessionPhone = getGuestSessionPhone(request);
  if (!sessionPhone) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = UpdateAccountSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe um nome e telefone válidos" },
      { status: 400 },
    );
  }

  const currentPhone = normalizePhone(sessionPhone);
  const nextPhone = result.data.phone;

  try {
    await dbConnect();
    await RSVPChangeNotificationDB.init();
    const session = await mongoose.startSession();
    let updatedAccount:
      | {
          name: string;
          phone: string;
          email: string | null;
          googleLinked: boolean;
        }
      | undefined;

    try {
      await session.withTransaction(async () => {
        const account = await GuestAccountDB.findOne({ phone: currentPhone })
          .select("email googleSub")
          .session(session);
        if (!account) throw new AccountNotFoundError();

        const existingResponses = await RSVPDB.find({ phone: currentPhone })
          .select("eventId name phone companionCount")
          .session(session)
          .lean();
        const existingRequests = await ParticipationRequestDB.find({
          phone: currentPhone,
        })
          .select("eventId guestName phone")
          .session(session)
          .lean();
        if (nextPhone !== currentPhone) {
          const phoneAccount = await GuestAccountDB.exists({
            phone: nextPhone,
          }).session(session);
          const existingResponse = await RSVPDB.exists({
            phone: nextPhone,
          }).session(session);
          const existingRequest = await ParticipationRequestDB.exists({
            phone: nextPhone,
          }).session(session);
          if (phoneAccount || existingResponse || existingRequest) {
            throw new PhoneInUseError();
          }

        }

        await RSVPDB.updateMany(
          { phone: currentPhone },
          { $set: { phone: nextPhone, name: result.data.name } },
          { session },
        );
        await ParticipationRequestDB.updateMany(
          { phone: currentPhone },
          {
            $set: {
              phone: nextPhone,
              guestName: result.data.name,
            },
          },
          { session },
        );
        for (const response of existingResponses) {
          await recordRSVPChanges({
            eventId: response.eventId,
            guestName: result.data.name,
            phone: nextPhone,
            changes: [
              ...(response.name !== result.data.name
                ? [{
                    field: "name" as const,
                    from: response.name,
                    to: result.data.name,
                  }]
                : []),
              ...(response.phone !== nextPhone
                ? [{
                    field: "phone" as const,
                    from: response.phone,
                    to: nextPhone,
                  }]
                : []),
            ],
            session,
          });
        }
        const responseEventIds = new Set(
          existingResponses.map((response) => String(response.eventId)),
        );
        for (const participationRequest of existingRequests) {
          if (responseEventIds.has(String(participationRequest.eventId))) {
            continue;
          }
          await recordRSVPChanges({
            eventId: participationRequest.eventId,
            guestName: result.data.name,
            phone: nextPhone,
            changes: [
              ...(participationRequest.guestName !== result.data.name
                ? [{
                    field: "name" as const,
                    from: participationRequest.guestName,
                    to: result.data.name,
                  }]
                : []),
              ...(participationRequest.phone !== nextPhone
                ? [{
                    field: "phone" as const,
                    from: participationRequest.phone,
                    to: nextPhone,
                  }]
                : []),
            ],
            session,
          });
        }

        const updated = await GuestAccountDB.findOneAndUpdate(
          { phone: currentPhone },
          { $set: { name: result.data.name, phone: nextPhone } },
          { new: true, runValidators: true, session },
        ).select("name phone email googleSub");
        if (!updated) throw new AccountNotFoundError();

        updatedAccount = {
          name: updated.name,
          phone: updated.phone,
          email: updated.email ?? null,
          googleLinked: Boolean(updated.googleSub),
        };
      });
    } finally {
      await session.endSession();
    }

    if (!updatedAccount) {
      throw new Error("A atualização da conta não foi concluída");
    }

    const response = NextResponse.json({ account: updatedAccount });
    setGuestSessionCookie(
      response,
      createGuestSessionToken(updatedAccount.phone),
    );
    return response;
  } catch (error) {
    if (error instanceof AccountNotFoundError) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }
    if (error instanceof PhoneInUseError) {
      return NextResponse.json(
        { message: "Este telefone já está associado a outra conta ou evento" },
        { status: 409 },
      );
    }
    if (transactionsUnavailable(error)) {
      return NextResponse.json(
        {
          message:
            "Esta operação exige um MongoDB configurado como replica set ou cluster Atlas.",
        },
        { status: 503 },
      );
    }
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        { message: "Este telefone já está associado a outra conta ou evento" },
        { status: 409 },
      );
    }
    console.error("Erro ao atualizar conta do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar sua conta" },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const sessionPhone = getGuestSessionPhone(request);
  if (!sessionPhone) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  try {
    await dbConnect();
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const accountExists = await GuestAccountDB.exists({
          phone: normalizePhone(sessionPhone),
        }).session(session);
        if (!accountExists) throw new AccountNotFoundError();

        await RSVPDB.deleteMany(
          { phone: normalizePhone(sessionPhone) },
          { session },
        );
        await ParticipationRequestDB.deleteMany(
          { phone: normalizePhone(sessionPhone) },
          { session },
        );
        await RSVPChangeNotificationDB.deleteMany(
          { phone: normalizePhone(sessionPhone) },
          { session },
        );
        await GuestAccountDB.deleteOne(
          { phone: normalizePhone(sessionPhone) },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }

    const response = NextResponse.json({ deleted: true });
    clearGuestSessionCookie(response);
    return response;
  } catch (error) {
    if (error instanceof AccountNotFoundError) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }
    if (transactionsUnavailable(error)) {
      return NextResponse.json(
        {
          message:
            "Esta operação exige um MongoDB configurado como replica set ou cluster Atlas.",
        },
        { status: 503 },
      );
    }
    console.error("Erro ao excluir conta do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível excluir sua conta" },
      { status: 500 },
    );
  }
}
