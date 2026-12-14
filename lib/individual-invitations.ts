import { createHash, randomBytes } from "node:crypto";
import { isValidInvitationToken } from "@/lib/invitation-token";
import dbConnect from "@/lib/mongodb";
import RSVPDB from "@/models/RSVPDB";
import IndividualInvitationDB from "@/models/IndividualInvitationDB";

export function individualInvitationToken() {
  return `i_${randomBytes(32).toString("base64url")}`;
}

export function invitationDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function resolveInvitation(eventId: string, token: unknown) {
  if (isValidInvitationToken(eventId, token)) return { kind: "legacy" as const };
  if (!/^[a-f0-9]{24}$/i.test(eventId) || typeof token !== "string" || !/^i_[A-Za-z0-9_-]{43}$/.test(token)) return null;
  await dbConnect();
  const entry = await IndividualInvitationDB.findOne({
    eventId, tokenHash: invitationDigest(token), revokedAt: null, expiresAt: { $gt: new Date() },
  }).select("guestId tokenHash claimable +email").lean<{ _id: unknown; guestId: unknown; tokenHash: string; email: string | null; claimable?: boolean }>();
  if (!entry || !(await RSVPDB.exists({ _id: entry.guestId, eventId }))) return null;
  return { kind: "individual" as const, ...entry };
}

export function invitationMayUseEmail(invitation: Awaited<ReturnType<typeof resolveInvitation>>, email: string) {
  const normalized = email.trim().toLowerCase();
  return Boolean(normalized && (invitation?.kind === "legacy" || (invitation?.kind === "individual" && (invitation.email === normalized || (invitation.claimable === true && invitation.email === null)))));
}
