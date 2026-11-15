import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import {
  isValidVerificationToken,
  splitEmailVerificationToken,
} from "@/lib/guest-email";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const redirectBase = "/guest/dashboard";

  const parsed = splitEmailVerificationToken(token);
  if (!parsed || !mongoose.Types.ObjectId.isValid(parsed.accountId)) {
    return NextResponse.redirect(
      new URL(`${redirectBase}?email=invalid`, request.url),
    );
  }

  try {
    await dbConnect();
    const account = await GuestAccountDB.findById(parsed.accountId).select(
      "email emailVerified +emailVerificationTokenHash +emailVerificationExpiresAt",
    );
    if (!account || !account.email) {
      return NextResponse.redirect(
        new URL(`${redirectBase}?email=invalid`, request.url),
      );
    }

    const expiresAt = account.emailVerificationExpiresAt;
    if (
      expiresAt &&
      expiresAt instanceof Date &&
      expiresAt.getTime() < Date.now()
    ) {
      return NextResponse.redirect(
        new URL(`${redirectBase}?email=expired`, request.url),
      );
    }

    if (!isValidVerificationToken(parsed.random, account.emailVerificationTokenHash)) {
      return NextResponse.redirect(
        new URL(`${redirectBase}?email=invalid`, request.url),
      );
    }

    account.emailVerified = true;
    account.emailVerificationTokenHash = undefined;
    account.emailVerificationExpiresAt = undefined;
    await account.save();

    return NextResponse.redirect(
      new URL(`${redirectBase}?email=verified`, request.url),
    );
  } catch (error) {
    console.error("Erro ao verificar e-mail do convidado:", error);
    return NextResponse.redirect(
      new URL(`${redirectBase}?email=error`, request.url),
    );
  }
}
