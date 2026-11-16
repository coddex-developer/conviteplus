import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPDB from "@/models/RSVPDB";
import type { Types } from "mongoose";

export async function backfillGuestAccountRecords(
  accountId: Types.ObjectId | string,
  phone: string | null | undefined,
) {
  if (!phone) return;
  await RSVPDB.updateMany(
    { phone, accountId: null },
    { $set: { accountId } },
  );
  await ParticipationRequestDB.updateMany(
    { phone, accountId: null },
    { $set: { accountId } },
  );
}

export function guestLookupFilter(identity: {
  accountId: string | null;
  phone: string | null;
}) {
  const conditions: Record<string, unknown>[] = [];
  if (identity.accountId) conditions.push({ accountId: identity.accountId });
  if (identity.phone) conditions.push({ phone: identity.phone });
  if (conditions.length === 0) return null;
  return { $or: conditions };
}
