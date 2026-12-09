import type { Types } from "mongoose";
import OrganizerMfaDB from "@/models/OrganizerMfaDB";

export type OrganizerMfaFailureState = { verificationFailures?: number; verificationBlockedUntil?: Date; verificationFailureExpiresAt?: Date };

export function organizerMfaBackoffSeconds(failures: number) {
  return failures < 3 ? 0 : Math.min(900, 30 * 2 ** Math.min(5, failures - 3));
}

export function organizerMfaRetryAfter(state: OrganizerMfaFailureState, now = Date.now()) {
  if (!state.verificationFailureExpiresAt || state.verificationFailureExpiresAt.getTime() <= now) return 0;
  return state.verificationBlockedUntil ? Math.max(0, Math.ceil((state.verificationBlockedUntil.getTime() - now) / 1000)) : 0;
}

export async function recordOrganizerMfaFailure(subjectId: Types.ObjectId, version: string, now = Date.now()) {
  const filter = { subjectId, version, state: "active" };
  // Expiration is explicit and cannot reset a newer concurrent failure window.
  await OrganizerMfaDB.updateOne({ ...filter, verificationFailureExpiresAt: { $lte: new Date(now) } }, {
    $set: { verificationFailures: 0, verificationFailureExpiresAt: new Date(now + 30 * 60_000) }, $unset: { verificationBlockedUntil: 1 },
  });
  const row = await OrganizerMfaDB.findOneAndUpdate(filter, { $inc: { verificationFailures: 1 }, $set: { verificationFailureExpiresAt: new Date(now + 30 * 60_000) } }, { new: true })
    .select("+verificationFailures").lean<{ verificationFailures: number }>();
  if (!row) return;
  // An older concurrent result cannot shorten the delay owned by a newer failure.
  await OrganizerMfaDB.updateOne({ ...filter, verificationFailures: row.verificationFailures }, {
    $max: { verificationBlockedUntil: new Date(now + organizerMfaBackoffSeconds(row.verificationFailures) * 1000) },
  });
}
