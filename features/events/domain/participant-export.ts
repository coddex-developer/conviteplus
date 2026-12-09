export const PARTICIPANT_EXPORT_LIMIT = 10000;
export const responseLabels: Record<string, string> = { pending: "Aguardando resposta", confirmed: "Confirmado", maybe: "Talvez", declined: "Não vai" };
export const ticketParticipantLabels: Record<string, string> = { issued: "Emitido", reserved: "Reservado", used: "Entrada registrada", cancelled: "Cancelado" };
export class ParticipantExportError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) { super(message); }
}
