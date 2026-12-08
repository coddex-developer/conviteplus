import type { Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { withDbTransaction } from "@/lib/db-transaction";
import { supportIdleMs } from "@/lib/support-display";
import GuestAccountDB from "@/models/GuestAccountDB";
import UserDB from "@/models/UserDB";
import SupportTicketDB from "@/models/SupportTicketDB";

type NewTicket = {
  requesterRole: "guest" | "organizer";
  requesterId: Types.ObjectId;
  organizationId: Types.ObjectId | null;
  requesterName?: string;
  subject: string;
  message: string;
};

/** A new ticket must contend with account deletion, including an already authenticated in-flight request. */
export async function createSupportTicketForAccount(input: NewTicket, suspended = false) {
  await dbConnect();
  await SupportTicketDB.init();
  return withDbTransaction(async session => {
    const guard = input.requesterRole === "guest"
      ? await GuestAccountDB.updateOne({ _id: input.requesterId, active: suspended ? false : { $ne: false }, emailVerified: true }, { $inc: { privacyGuard: 1 } }, { session })
      : await UserDB.updateOne({ _id: input.requesterId, role: "organizer", active: !suspended, emailVerifiedAt: { $type: "date" } }, { $inc: { privacyGuard: 1 } }, { session });
    if (!guard.matchedCount) return null;
    const now = new Date();
    return new SupportTicketDB({
      ...input, status: "open", createdAt: now, lastActivityAt: now, lastRequesterMessageAt: now,
      chatExpiresAt: new Date(now.getTime() + supportIdleMs), adminUnread: true,
    }).save({ session });
  });
}
