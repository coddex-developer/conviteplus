import "server-only";
import type { ClientSession, Types } from "mongoose";
import EventTicketConfigDB from "@/models/EventTicketConfigDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import TicketWaitlistDB from "@/models/TicketWaitlistDB";
import TicketCouponDB from "@/models/TicketCouponDB";
import TicketGatePermissionDB from "@/models/TicketGatePermissionDB";
import TicketMailDB from "@/models/TicketMailDB";
import TicketTransferDB from "@/models/TicketTransferDB";
import TicketTransferAuditDB from "@/models/TicketTransferAuditDB";
import TicketTrafficDB from "@/models/TicketTrafficDB";

/** Any historical ticket, order or published configuration disqualifies a draft. */
export async function blockedTicketDraftIds(eventIds: Types.ObjectId[], session?: ClientSession) {
  const blocked = new Set<string>();
  if (!eventIds.length) return blocked;
  const match = { eventId: { $in: eventIds } };
  const queries = [
    EventTicketConfigDB.distinct("eventId", { ...match, $or: [{ enabled: true }, { allocated: { $gt: 0 } }, { cancelledAt: { $ne: null } }, { publicationPausedAt: { $ne: null } }, { salesClosedAt: { $ne: null } }] }),
    EventTicketLotDB.distinct("eventId", { ...match, $or: [{ status: { $ne: "draft" } }, { allocated: { $gt: 0 } }] }),
    EventTicketDB.distinct("eventId", match),
    EventTicketOrderDB.distinct("eventId", match),
    TicketWaitlistDB.distinct("eventId", match),
    TicketCouponDB.distinct("eventId", { ...match, uses: { $gt: 0 } }),
    TicketMailDB.distinct("eventId", match),
    TicketTransferDB.distinct("eventId", match),
    TicketTransferAuditDB.distinct("eventId", match),
  ];
  // MongoDB transactions must not execute operations in parallel.
  if (session) {
    for (const query of queries) for (const id of await query.session(session)) blocked.add(String(id));
  } else {
    for (const ids of await Promise.all(queries)) for (const id of ids) blocked.add(String(id));
  }
  return blocked;
}

export async function removeTicketDraftConfiguration(eventIds: Types.ObjectId[], organizationId: Types.ObjectId, session: ClientSession) {
  if (!eventIds.length) return;
  const match = { eventId: { $in: eventIds } };
  await EventTicketLotDB.deleteMany({ ...match, organizationId }, { session });
  await EventTicketConfigDB.deleteMany(match, { session });
  await TicketCouponDB.deleteMany({ ...match, organizationId }, { session });
  await TicketGatePermissionDB.deleteMany({ ...match, organizationId }, { session });
  await TicketTrafficDB.deleteMany(match, { session });
}
