import type { ClientSession, Types } from "mongoose";
import GuestAccountDB from "@/models/GuestAccountDB";

/** Serializes new guest obligations with account deletion; an existence read alone cannot prevent that race. */
export async function lockGuestForWrite(accountId: string | Types.ObjectId, session: ClientSession, verified = true) {
  const result = await GuestAccountDB.updateOne({ _id: accountId, active: { $ne: false }, ...(verified ? { emailVerified: true } : {}) },
    { $inc: { privacyGuard: 1 } }, { session });
  return result.matchedCount === 1;
}
