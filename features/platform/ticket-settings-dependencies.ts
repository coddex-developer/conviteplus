export type TicketActivationSettings = { isolated: boolean; environment: string; liveReady?: boolean; marketplaceReady?: boolean };

/** Mirrors server activation guards; turning a resource off remains available. */
export function ticketActivationBlock(key: string, next: boolean, settings: TicketActivationSettings): string | null {
  if (next && key.endsWith("_TEST_ENABLED") && !settings.isolated) return "A ativação exige banco de homologação isolado, configurado no servidor.";
  if (next && key === "TICKETING_MARKETPLACE_PRODUCTION_ENABLED" && (settings.environment !== "production" || !settings.liveReady)) return "O Marketplace real exige ambiente de produção e liberação técnica no servidor.";
  if (!next && key === "TICKETING_SALES_PAUSED" && !settings.marketplaceReady) return "Configure e habilite o Marketplace antes de abrir novas vendas.";
  return null;
}

export function ticketDependencyNote(key: string): string {
  if (key === "TICKETING_EXPERIMENTAL") return "É a dependência principal dos recursos de ingressos.";
  if (key === "TICKETING_SALES_PAUSED") return "Pausar impede novas vendas pagas; conciliação e webhooks continuam disponíveis.";
  if (key.includes("AUTO_REFUNDS")) return "Requer módulo ativo, reembolsos habilitados, Marketplace configurado e worker autenticado.";
  if (key.includes("EMAIL")) return "Requer módulo ativo e SMTP disponível; em teste, somente destinatários autorizados.";
  if (key.includes("MARKETPLACE")) return "Requer módulo ativo, credenciais válidas, origem HTTPS e assinatura do webhook.";
  if (key.includes("COUPONS") || key.includes("REFUNDS") || key.includes("RELEASE")) return "Requer módulo ativo e Marketplace configurado no mesmo ambiente.";
  if (key.includes("MULTI")) return "Requer módulo ativo e migração dos índices conferida no banco correspondente.";
  return "Depende da modalidade de ingressos e das permissões de cada evento.";
}
