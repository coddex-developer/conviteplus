
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatBrl(cents: number) {
  return brl.format(cents / 100);
}

export function subscriptionStatus(row: { revokedAt?: Date | null; expiresAt: Date; status?: string; pastDueAt?: Date|null }) {
  if (row.revokedAt) return "Revogada";
  if (row.status === "past_due" || row.pastDueAt) return "Pagamento atrasado";
  if (row.status === "cancellation_scheduled") return "Cancelamento agendado";
  return row.expiresAt.getTime() <= Date.now() ? "Vencida" : "Ativa";
}
