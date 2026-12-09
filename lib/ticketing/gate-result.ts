import type { ClientSession, Types } from "mongoose";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import UserDB from "@/models/UserDB";
import { currentHolder } from "./holder";

export type GateAdmission = {
  holderName: string;
  lotName: string;
  ticketNumber: number;
  checkedInAt: string | null;
  checkedInBy: string | null;
};
type Ticket = {
  accountId: Types.ObjectId; holderAccountId?: Types.ObjectId | null;
  eventId: Types.ObjectId; lotId?: Types.ObjectId | null; seatNumber?: number;
  checkedInAt?: Date | null; checkedInBy?: Types.ObjectId | null;
};
const label = (value: unknown, fallback: string) => typeof value === "string" && value.trim() ? value.trim().slice(0, 150) : fallback;

/** Call only after event authorization and an exact, event-scoped token match.
 * Reads remain in the check-in transaction; no email, token or account ID leaves it.
 */
export async function gateAdmission(ticket: Ticket, organizationId: Types.ObjectId, session: ClientSession): Promise<GateAdmission> {
  const holder = await GuestAccountDB.findOne({ _id: currentHolder(ticket) }).select("name").session(session);
  const lot = ticket.lotId ? await EventTicketLotDB.findOne({ _id: ticket.lotId, eventId: ticket.eventId, organizationId }).select("name").session(session) : null;
  const operator = ticket.checkedInBy ? await UserDB.findOne({ _id: ticket.checkedInBy, role: "organizer" }).select("name").session(session) : null;
  return {
    holderName: label(holder?.name, "Titular indisponível"),
    lotName: label(lot?.name, "Lote indisponível"),
    ticketNumber: Number.isSafeInteger(ticket.seatNumber) && (ticket.seatNumber ?? 0) > 0 ? ticket.seatNumber! : 1,
    checkedInAt: ticket.checkedInAt instanceof Date && Number.isFinite(ticket.checkedInAt.getTime()) ? ticket.checkedInAt.toISOString() : null,
    checkedInBy: operator ? label(operator.name, "Responsável indisponível") : null,
  };
}
