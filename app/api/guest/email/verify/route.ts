import { withApiContract, logApiError } from "@/shared/http/contract";
import dbConnect from "@/lib/mongodb";
import GuestAccountDB from "@/models/GuestAccountDB";
import {
  isValidVerificationToken,
  splitEmailVerificationToken,
} from "@/lib/guest-email";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

async function handleGET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  const redirectBase = "/convidado";

  const parsed = /^[a-f0-9]{24}\.[A-Za-z0-9_-]{43}$/i.test(token) ? splitEmailVerificationToken(token) : null;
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
      !(expiresAt instanceof Date) ||
      !Number.isFinite(expiresAt.getTime()) ||
      expiresAt.getTime() <= Date.now()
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

    // Consume the exact proof only once and only for the address it was read for.
    const consumed = await GuestAccountDB.updateOne({
      _id: account._id,
      email: account.email,
      active: { $ne: false },
      emailVerificationTokenHash: account.emailVerificationTokenHash,
      emailVerificationExpiresAt: { $gt: new Date() },
    }, {
      $set: { emailVerified: true },
      $unset: { emailVerificationTokenHash: "", emailVerificationExpiresAt: "" },
    });
    if (consumed.modifiedCount !== 1) {
      return NextResponse.redirect(new URL(`${redirectBase}?email=invalid`, request.url));
    }

    return NextResponse.redirect(
      new URL(`${redirectBase}?email=verified`, request.url),
    );
  } catch {
    logApiError("/api/guest/email/verify");
    return NextResponse.redirect(
      new URL(`${redirectBase}?email=error`, request.url),
    );
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/guest/email/verify",
  kind: "callback",
  body: { type: "none" },
  origin: "none",
  rate: { limit: 60, seconds: 60 },
  response: "preserve"
}, handleGET);
