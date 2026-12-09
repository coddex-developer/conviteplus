import { withApiContract, logApiError } from "@/shared/http/contract";
import { resolveProfilePicture } from "@/lib/shared-profile-picture";
import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import { guestAccountForClient } from "@/lib/guest-account";
import { requestOtp } from "@/lib/guest-otp";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const EmailPatchSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(254)
      .refine((value) => value === "" || z.email().safeParse(value).success)
      .nullable()
      .optional(),
    emailNotificationsEnabled: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Informe ao menos uma alteração",
  });

function findAccount(accountId: string) {
  return GuestAccountDB.findById(accountId).select(
    "name phone email pendingEmail emailVerified emailNotificationsEnabled googlePicture profilePicture profilePictureUpdatedAt +googleSub",
  );
}

async function handlePATCH(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = EmailPatchSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe um e-mail válido" },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const account = await findAccount(identity.accountId);
    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }

    if (result.data.emailNotificationsEnabled !== undefined) {
      account.emailNotificationsEnabled =
        result.data.emailNotificationsEnabled;
    }

    let emailToVerify: string | null = null;
    if (result.data.email !== undefined) {
      const nextEmail = result.data.email?.toLowerCase() || null;
      if (!account.googleSub && !nextEmail) {
        return NextResponse.json(
          { message: "Mantenha um e-mail para acessar sua conta." },
          { status: 400 },
        );
      }
      if (account.googleSub && nextEmail !== account.email) {
        return NextResponse.json(
          { message: "O e-mail desta conta é gerenciado pelo Google." },
          { status: 403 },
        );
      }

      if (nextEmail === account.email && account.emailVerified) {
        account.pendingEmail = undefined;
      } else if (nextEmail && nextEmail !== account.pendingEmail) {
        const emailOwner = await GuestAccountDB.exists({
          email: nextEmail,
          _id: { $ne: account._id },
        });
        if (emailOwner) {
          return NextResponse.json(
            { message: "Este e-mail já está associado a outra conta" },
            { status: 409 },
          );
        }
        account.pendingEmail = nextEmail;
        emailToVerify = nextEmail;
      }
    }

    await account.save();

    if (emailToVerify) {
      const outcome = await requestOtp(emailToVerify, "verification");
      if (!outcome.ok) {
        return NextResponse.json({
          account: { ...guestAccountForClient(account), googlePicture: await resolveProfilePicture("guest",account) },
          verificationMessage: outcome.message,
        });
      }
    }
    return NextResponse.json({ account: { ...guestAccountForClient(account), googlePicture: await resolveProfilePicture("guest",account) } });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        { message: "Este e-mail já está associado a outra conta" },
        { status: 409 },
      );
    }
    logApiError("/api/guest/account/email");
    return NextResponse.json(
      { message: "Não foi possível atualizar seu e-mail" },
      { status: 500 },
    );
  }
}

async function handlePOST(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();

  try {
    await dbConnect();
    const account = await findAccount(identity.accountId);
    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }
    const address = account.pendingEmail ?? (!account.emailVerified ? account.email : null);
    if (!address) {
      return NextResponse.json({ message: "Nenhum e-mail está aguardando verificação." }, { status: 409 });
    }

    const outcome = await requestOtp(address, "verification");
    if (!outcome.ok) {
      return NextResponse.json({ message: outcome.message }, { status: outcome.status });
    }

    return NextResponse.json({ account: { ...guestAccountForClient(account), googlePicture: await resolveProfilePicture("guest",account) } });
  } catch {
    logApiError("/api/guest/account/email");
    return NextResponse.json(
      { message: "Não foi possível reenviar a verificação" },
      { status: 500 },
    );
  }
}

export const PATCH = withApiContract({
  method: "PATCH",
  route: "/api/guest/account/email",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "json", maxBytes: 2048 },
  origin: "same-origin",
  rate: { limit: 10, seconds: 60 }
}, handlePATCH);

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/account/email",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "none" },
  origin: "same-origin",
  rate: { limit: 10, seconds: 60 }
}, handlePOST);
