import { createHmac, timingSafeEqual } from "node:crypto";
import mongoose from "mongoose";

function getInvitationSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("JWT_SECRET deve conter pelo menos 32 bytes");
  }
  return secret;
}

export function createInvitationToken(eventId: string) {
  return createHmac("sha256", getInvitationSecret())
    .update(`conviteplus:event-invitation:${eventId}`)
    .digest("base64url");
}

export function isValidInvitationToken(eventId: string, token: unknown) {
  if (
    !mongoose.Types.ObjectId.isValid(eventId) ||
    typeof token !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(token)
  ) {
    return false;
  }
  try {
    const expected = Buffer.from(createInvitationToken(eventId));
    const actual = Buffer.from(token);
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  } catch (error) {
    console.error("Configuração de link de convite inválida:", error);
    return false;
  }
}
