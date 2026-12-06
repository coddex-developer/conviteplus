import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import type { ClientSession, Types } from "mongoose";

export type RSVPChange = {
  field: "name" | "phone" | "status" | "companionCount" | "childCompanionCount" | "giftReserved" | "giftReleased";
  from: string | number;
  to: string | number;
};

type RecordRSVPChangesInput = {
  eventId: Types.ObjectId | string;
  guestName: string;
  phone: string;
  changes: RSVPChange[];
  session?: ClientSession;
};

export async function recordRSVPChanges({
  eventId,
  guestName,
  phone,
  changes,
  session,
}: RecordRSVPChangesInput) {
  if (changes.length === 0) return;
  const notification = new RSVPChangeNotificationDB({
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
