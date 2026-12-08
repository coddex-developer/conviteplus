import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import { withDbTransaction } from "@/lib/db-transaction";
import { lockGuestForWrite } from "@/lib/privacy/guard";
import type { ClientSession, Types } from "mongoose";

export type RSVPChange = {
  field: "name" | "phone" | "status" | "companionCount" | "childCompanionCount" | "giftReserved" | "giftReleased";
  from: string | number;
  to: string | number;
};

type RecordRSVPChangesInput = {
  accountId?: Types.ObjectId | string;
  eventId: Types.ObjectId | string;
  guestName: string;
  phone: string;
  changes: RSVPChange[];
  session?: ClientSession;
};

export async function recordRSVPChanges({
  accountId,
  eventId,
  guestName,
  phone,
  changes,
  session,
}: RecordRSVPChangesInput) {
  if (changes.length === 0) return;
  if (accountId && !session) {
    return withDbTransaction(async transaction => {
      if (!await lockGuestForWrite(accountId, transaction, false)) return;
      await recordRSVPChanges({ accountId, eventId, guestName, phone, changes, session: transaction });
    });
  }
  const notification = new RSVPChangeNotificationDB({
    accountId,
    eventId,
    guestName,
    phone,
    changes,
  });
  if (session) {
    await notification.save({ session });
    return;
  }
  await notification.save();
}
