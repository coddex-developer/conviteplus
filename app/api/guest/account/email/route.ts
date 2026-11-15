import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import {
  createEmailVerificationToken,
  sendEmailVerification,
} from "@/lib/guest-email";
import { getAdminSettingsRecord } from "@/lib/admin-settings";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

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

function accountForClient(account: {
  _id: unknown;
  name?: string;
  phone?: string | null;
  email?: string | null;
  emailVerified?: boolean;
  emailNotificationsEnabled?: boolean;
  googlePicture?: string | null;
  googleSub?: string | null;
}) {
  return {
    name: account.name ?? "",
    phone: account.phone ?? null,
    email: account.email ?? null,
    emailVerified: account.emailVerified === true,
    emailNotificationsEnabled: account.emailNotificationsEnabled !== false,
    googlePicture: account.googlePicture ?? null,
    googleLinked: Boolean(account.googleSub),
  };
}

function findAccount(identity: {
  accountId: string | null;
  phone: string | null;
}) {
  const query = identity.accountId
    ? GuestAccountDB.findById(identity.accountId)
    : GuestAccountDB.findOne({ phone: identity.phone });
  return query.select(
    "name phone email emailVerified emailNotificationsEnabled googlePicture +googleSub +emailVerificationTokenHash +emailVerificationExpiresAt",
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

  const result = EmailPatchSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe um e-mail válido" },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const account = await findAccount(identity);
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

    if (result.data.email !== undefined) {
      const nextEmail = result.data.email?.toLowerCase() ?? null;

      if (!nextEmail) {
        account.email = undefined;
        account.emailVerified = false;
        account.emailVerificationTokenHash = undefined;
        account.emailVerificationExpiresAt = undefined;
      } else if (nextEmail !== account.email || account.emailVerified !== true) {
        const emailOwner = await GuestAccountDB.findOne({
          email: nextEmail,
          _id: { $ne: account._id },
        }).select("_id");
        if (emailOwner) {
          return NextResponse.json(
            { message: "Este e-mail já está associado a outra conta" },
            { status: 409 },
          );
        }

        const isGoogleEmail = Boolean(account.googleSub) && nextEmail === account.email;
        account.email = nextEmail;
        account.emailVerified = isGoogleEmail;
        account.emailVerificationTokenHash = undefined;
        account.emailVerificationExpiresAt = undefined;

        if (!isGoogleEmail) {
          const { token, hash } = createEmailVerificationToken(
            String(account._id),
          );
          account.emailVerificationTokenHash = hash;
          account.emailVerificationExpiresAt = new Date(
            Date.now() + VERIFICATION_TTL_MS,
          );
          await account.save();

          const settings = await getAdminSettingsRecord();
          const publicAppUrl =
            settings?.publicAppUrl ||
            process.env.PUBLIC_APP_URL ||
            "http://localhost:3000";
          try {
            await sendEmailVerification({
              email: nextEmail,
              name: account.name || "Convidado",
              token,
              publicAppUrl,
            });
          } catch (error) {
            console.error("Erro ao enviar e-mail de verificação:", error);
          }
        }
      }
    }

    await account.save();
    return NextResponse.json({ account: accountForClient(account) });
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
    console.error("Erro ao atualizar e-mail do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar seu e-mail" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const identity = getGuestSessionIdentity(request);
  if (!identity) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  try {
    await dbConnect();
    const account = await findAccount(identity);
    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }
    if (!account.email || account.emailVerified === true) {
      return NextResponse.json({ account: accountForClient(account) });
    }

    const { token, hash } = createEmailVerificationToken(String(account._id));
    account.emailVerificationTokenHash = hash;
    account.emailVerificationExpiresAt = new Date(
      Date.now() + VERIFICATION_TTL_MS,
    );
    await account.save();

    const settings = await getAdminSettingsRecord();
    const publicAppUrl =
      settings?.publicAppUrl || process.env.PUBLIC_APP_URL || "http://localhost:3000";
    try {
      await sendEmailVerification({
        email: account.email,
        name: account.name || "Convidado",
        token,
        publicAppUrl,
      });
    } catch (error) {
      console.error("Erro ao reenviar e-mail de verificação:", error);
    }

    return NextResponse.json({ account: accountForClient(account) });
  } catch (error) {
    console.error("Erro ao reenviar verificação de e-mail:", error);
    return NextResponse.json(
      { message: "Não foi possível reenviar a verificação" },
      { status: 500 },
    );
  }
}

