import type { Types } from "mongoose";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventTicketLotDB from "@/models/EventTicketLotDB";
import GuestAccountDB from "@/models/GuestAccountDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { ticketValue } from "@/lib/ticketing/settings";
import { csvLine } from "@/lib/ticketing/csv";
import { PARTICIPANT_EXPORT_LIMIT, ParticipantExportError, responseLabels, ticketParticipantLabels } from "../domain/participant-export";

type Scope = { organizationId: Types.ObjectId; userId: Types.ObjectId };
export async function organizerParticipantCsv(scope: Scope, id: string, status?: string) {
  const event = await EventDB.findOne({ _id: id, organizationId: scope.organizationId }).select("ticketingMode guests").lean();
  if (!event) throw new ParticipantExportError("Evento não encontrado.", "NOT_FOUND", 404);
  const tooLarge = () => new ParticipantExportError("A exportação aceita até 10.000 participantes por arquivo. Escolha um estado para reduzir a lista.", "EXPORT_LIMIT", 422);
  if (event.ticketingMode) {
    if (await ticketValue("TICKETING_EXPERIMENTAL") !== "true" || !await OrganizationMemberDB.exists({ ...scope, active: true, role: "owner" })) throw new ParticipantExportError("Evento não encontrado.", "NOT_FOUND", 404);
    if (status && !Object.hasOwn(ticketParticipantLabels, status)) throw new ParticipantExportError("Escolha um estado de ingresso válido.", "INVALID_FILTER", 400);
    const rows = await EventTicketDB.find({ eventId: event._id, ...(status ? { status } : {}) }).select("_id accountId holderAccountId lotId status checkedInAt").sort({ _id: 1 }).limit(PARTICIPANT_EXPORT_LIMIT + 1).lean();
    if (rows.length > PARTICIPANT_EXPORT_LIMIT) throw tooLarge();
    const [accounts, lots] = await Promise.all([
      GuestAccountDB.find({ _id: { $in: rows.map(row => row.holderAccountId ?? row.accountId) }, active: { $ne: false } }).select("_id name").lean(),
      EventTicketLotDB.find({ eventId: event._id, organizationId: scope.organizationId, _id: { $in: rows.map(row => row.lotId) } }).select("_id name").lean(),
    ]);
    const names = new Map(accounts.map(row => [String(row._id), row.name])), lotNames = new Map(lots.map(row => [String(row._id), row.name]));
    return { count: rows.length, csv: "\uFEFF" + csvLine(["Referência", "Titular", "Lote", "Estado", "Entrada registrada (UTC)"]) + rows.map(row => csvLine([String(row._id), names.get(String(row.holderAccountId ?? row.accountId)) ?? "Titular indisponível", lotNames.get(String(row.lotId)) ?? "Ingresso", ticketParticipantLabels[row.status] ?? "Indisponível", row.checkedInAt])).join("") };
  }
  if (status && !Object.hasOwn(responseLabels, status)) throw new ParticipantExportError("Escolha uma resposta válida.", "INVALID_FILTER", 400);
  const rows = await RSVPDB.find({ eventId: event._id, ...(status ? { status } : {}) }).select("name phone status companionCount childCompanionCount").sort({ _id: 1 }).limit(PARTICIPANT_EXPORT_LIMIT + 1).lean();
  const legacy: string[] = !status || status === "confirmed" ? event.guests ?? [] : [];
  if (rows.length + legacy.length > PARTICIPANT_EXPORT_LIMIT) throw tooLarge();
  return { count: rows.length + legacy.length, csv: "\uFEFF" + csvLine(["Nome", "Telefone", "Resposta", "Acompanhantes adultos", "Acompanhantes crianças", "Origem"]) + rows.map(row => csvLine([row.name, row.phone, responseLabels[row.status] ?? "Indisponível", row.status === "confirmed" ? Math.max(0, (row.companionCount ?? 0) - (row.childCompanionCount ?? 0)) : 0, row.status === "confirmed" ? row.childCompanionCount ?? 0 : 0, "Lista atual"])).join("") + legacy.map(name => csvLine([name, "", "Confirmado", 0, 0, "Lista anterior"])).join("") };
}
