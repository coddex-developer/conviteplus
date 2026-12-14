import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import { withDbTransaction } from "@/lib/db-transaction";
import { lockGuestForWrite } from "@/lib/privacy/guard";
import type { ClientSession, Types } from "mongoose";
import { flushNotificationDeliveriesSoon } from "@/lib/notification-center/flush";

export type RSVPChange = {
  field: "name" | "phone" | "status" | "companionCount" | "childCompanionCount" | "giftReserved" | "giftReleased" | "accountLinked";
  from: string | number;
  to: string | number;
};

type RecordRSVPChangesInput = {
  accountId: Types.ObjectId | string;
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
  if (!session) {
    return withDbTransaction(async transaction => {
      await recordRSVPChanges({ accountId, eventId, guestName, phone, changes, session: transaction });
    });
  }
  if (!await lockGuestForWrite(accountId, session, false)) return;
  const notification = new RSVPChangeNotificationDB({
    accountId,
    eventId,
    guestName,
    phone,
    changes,
  });
  await notification.save({ session });
  flushNotificationDeliveriesSoon({ eventId: String(eventId), guestAccountId: String(accountId) });
}
