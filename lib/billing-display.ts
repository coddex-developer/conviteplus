
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatBrl(cents: number) {
  return brl.format(cents / 100);
}

export function subscriptionStatus(row: { revokedAt?: Date | null; expiresAt: Date }) {
  if (row.revokedAt) return "Revogada";
  return row.expiresAt.getTime() <= Date.now() ? "Vencida" : "Ativa";
}
