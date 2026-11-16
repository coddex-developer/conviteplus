import {
  clearGuestSessionCookie,
  createGuestSessionToken,
  getGuestSessionIdentity,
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
import { sendGuestAccountDeletedEmail } from "@/lib/guest-email";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const UpdateAccountSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    phone: PhoneSchema.nullable().optional(),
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

  const identity = getGuestSessionIdentity(request);
  if (!identity) {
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

  try {
    await dbConnect();
    const accountQuery = identity.accountId
      ? GuestAccountDB.findById(identity.accountId)
      : GuestAccountDB.findOne({ phone: identity.phone });
    const currentAccount = await accountQuery.select("name phone email emailVerified emailNotificationsEnabled googlePicture +googleSub");
    if (!currentAccount) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }

    const currentPhone = currentAccount.phone
      ? normalizePhone(currentAccount.phone)
      : null;
    const nextPhone = result.data.phone ?? currentPhone;

    if (!currentPhone) {
      if (nextPhone && (await GuestAccountDB.exists({ phone: nextPhone }))) {
        return NextResponse.json(
          { message: "Este telefone já está associado a outra conta" },
          { status: 409 },
        );
      }
      currentAccount.name = result.data.name;
      if (nextPhone) currentAccount.phone = nextPhone;
      await currentAccount.save();
      const account = {
        name: currentAccount.name,
        phone: currentAccount.phone ?? null,
        email: currentAccount.email ?? null,
        emailVerified: currentAccount.emailVerified === true,
        emailNotificationsEnabled:
          currentAccount.emailNotificationsEnabled !== false,
        googlePicture: currentAccount.googlePicture ?? null,
        googleLinked: Boolean(currentAccount.googleSub),
      };
      const response = NextResponse.json({ account });
      setGuestSessionCookie(
        response,
        createGuestSessionToken(String(currentAccount._id), currentAccount.phone),
      );
      return response;
    }

    if (!nextPhone) {
      return NextResponse.json(
        { message: "Não é possível remover o telefone desta conta" },
        { status: 400 },
      );
    }

    await RSVPChangeNotificationDB.init();
    const session = await mongoose.startSession();
    let updatedAccount:
      | {
          name: string;
          phone: string | null;
          email: string | null;
          emailVerified: boolean;
          emailNotificationsEnabled: boolean;
          googlePicture: string | null;
          googleLinked: boolean;
          accountId: string;
        }
      | undefined;

    try {
      await session.withTransaction(async () => {
        const account = await (identity.accountId
          ? GuestAccountDB.findById(identity.accountId)
          : GuestAccountDB.findOne({ phone: currentPhone }))
          .select("email +googleSub")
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
          { _id: account._id },
          { $set: { name: result.data.name, phone: nextPhone } },
          { new: true, runValidators: true, session },
        ).select("name phone email emailVerified emailNotificationsEnabled googlePicture +googleSub");
        if (!updated) throw new AccountNotFoundError();

        updatedAccount = {
          name: updated.name,
          phone: updated.phone,
          email: updated.email ?? null,
          emailVerified: updated.emailVerified === true,
          emailNotificationsEnabled: updated.emailNotificationsEnabled !== false,
          googlePicture: updated.googlePicture ?? null,
          googleLinked: Boolean(updated.googleSub),
          accountId: String(updated._id),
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
      createGuestSessionToken(updatedAccount.accountId, updatedAccount.phone),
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

  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  try {
    await dbConnect();
    const session = await mongoose.startSession();
    let deletedEmail: string | null = null;
    let deletedName = "";
    try {
      await session.withTransaction(async () => {
        const accountFilter = identity.accountId
          ? { _id: identity.accountId }
          : { phone: normalizePhone(identity.phone ?? "") };
        const account = await GuestAccountDB.findOne(accountFilter)
          .select("phone name email emailVerified")
          .session(session);
        if (!account) throw new AccountNotFoundError();

        deletedName = account.name ?? "";
        deletedEmail =
          account.email && account.emailVerified === true ? account.email : null;

        if (account.phone) {
          const phone = normalizePhone(account.phone);
          await RSVPDB.deleteMany({ phone }, { session });
          await ParticipationRequestDB.deleteMany({ phone }, { session });
          await RSVPChangeNotificationDB.deleteMany({ phone }, { session });
        }
        await GuestAccountDB.deleteOne({ _id: account._id }, { session });
      });
    } finally {
      await session.endSession();
    }

    // O e-mail só é enviado após a exclusão ser confirmada. Usamos o endereço
    // verificado capturado antes da remoção do documento.
    if (deletedEmail) {
      await sendGuestAccountDeletedEmail({
        email: deletedEmail,
        name: deletedName,
      });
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
