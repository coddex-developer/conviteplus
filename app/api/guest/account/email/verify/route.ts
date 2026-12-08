import { withApiContract, logApiError } from "@/shared/http/contract";
import { resolveProfilePicture } from "@/lib/shared-profile-picture";
import {
  getGuestSessionIdentity,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import { verifyOtp } from "@/lib/guest-otp";
import { getGuestAccount, guestAccountForClient } from "@/lib/guest-account";
import GuestAccountDB from "@/models/GuestAccountDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

async function handlePOST(request: NextRequest) {
  const identity = await getGuestSessionIdentity(request);
  if (!identity) return guestAuthorizationError();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = z
    .object({ code: z.string().trim().regex(/^\d{6}$/) })
    .strict()
    .safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe o código de seis dígitos" },
      { status: 400 },
    );
  }

  try {
    const account = await getGuestAccount(identity.accountId);
    if (!account) {
      return NextResponse.json(
        { message: "Conta de convidado não encontrada" },
        { status: 404 },
      );
    }
    const address = account.pendingEmail ?? (!account.emailVerified ? account.email : null);
    if (!address) {
      return NextResponse.json(
        { message: "Adicione um e-mail antes de confirmá-lo" },
        { status: 409 },
      );
    }

    const verification = await verifyOtp(address, "verification", result.data.code);
    if (!verification.ok) {
      return NextResponse.json({ message: verification.message }, { status: 401 });
    }

    const updated = await GuestAccountDB.findOneAndUpdate(
      {
        _id: account._id,
        ...(account.pendingEmail
          ? { pendingEmail: address }
          : { email: address, emailVerified: { $ne: true }, pendingEmail: null }),
      },
      {
        $set: { email: address, emailVerified: true },
        $unset: { pendingEmail: "", emailVerificationTokenHash: "", emailVerificationExpiresAt: "" },
      },
      { new: true, runValidators: true },
    ).select("+googleSub");
    if (!updated) {
      return NextResponse.json({ message: "O e-mail pendente mudou. Solicite um novo código." }, { status: 409 });
    }

    return NextResponse.json({ account: { ...guestAccountForClient(updated), googlePicture: await resolveProfilePicture("guest",updated) } });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Este e-mail já está associado a outra conta." }, { status: 409 });
    }
    logApiError("/api/guest/account/email/verify");
    return NextResponse.json(
      { message: "Não foi possível confirmar seu e-mail" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/guest/account/email/verify",
  kind: "private",
  authorize: async (request) => { const actor = await getGuestSessionIdentity(request); return actor ? { subject: actor.accountId } : null; },
  body: { type: "json", maxBytes: 1024 },
  origin: "same-origin",
  rate: { limit: 10, seconds: 60 }
}, handlePOST);
