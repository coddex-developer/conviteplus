export const ticketFlags = [
  ["TICKETING_EXPERIMENTAL", "Modalidade de ingressos", "Permite que proprietários criem eventos com ingressos."],
  ["TICKETING_FREE_ENABLED", "Inscrições gratuitas", "Permite ativação de lotes e inscrições."],
  ["TICKETING_SALES_PAUSED", "Pausar novas vendas pagas", "Mantém conciliação e webhooks disponíveis."],
  ["TICKETING_MARKETPLACE_TEST_ENABLED", "Marketplace de teste", "Somente em homologação isolada."],
  ["TICKETING_MULTI_TEST_ENABLED", "Múltiplos ingressos", "Requer migração dos índices no banco de teste."],
  ["TICKETING_COUPONS_TEST_ENABLED", "Cupons de teste", "Permite descontos no checkout de teste."],
  ["TICKETING_TRANSFER_ENABLED", "Transferência", "Permite transferir titularidade."],
  ["TICKETING_RELEASE_TEST_ENABLED", "Liberação de reservas", "Somente reservas verificadas em homologação."],
  ["TICKETING_REFUNDS_TEST_ENABLED", "Reembolsos de teste", "Autoriza solicitação e revisão de estornos."],
  ["TICKETING_AUTO_REFUNDS_TEST_ENABLED", "Reembolso coletivo", "Depende de reembolso de teste e worker."],
  ["TICKETING_EMAIL_TEST_ENABLED", "E-mails de teste", "Envia somente a destinatários autorizados."],
  ["TICKETING_MARKETPLACE_PRODUCTION_ENABLED","Marketplace de produção","Depende da validação e configuração de produção."],
  ["TICKETING_MULTI_ENABLED","Múltiplos ingressos reais","Requer índices conferidos."],
  ["TICKETING_COUPONS_ENABLED","Cupons reais","Permite descontos nos pedidos reais."],
  ["TICKETING_EMAIL_ENABLED","E-mails transacionais reais","Envia apenas aos destinatários verificados."],
  ["TICKETING_RELEASE_ENABLED","Liberação de reservas reais","Exige confirmação terminal do provedor."],
  ["TICKETING_REFUNDS_ENABLED","Reembolsos reais","Exige confirmação do provedor."],
  ["TICKETING_AUTO_REFUNDS_ENABLED","Reembolso coletivo real","Depende de worker e reembolsos habilitados."],
] as const;
export type TicketFlag = typeof ticketFlags[number][0];
export const ticketPublicFields = ["TICKETING_MP_CLIENT_ID","TICKETING_MP_ORIGIN","TICKETING_MP_FEE_BPS","TICKETING_MP_MIN_FEE_CENTS","TICKETING_MAX_CAPACITY","TICKETING_MAX_EVENTS_PER_ORGANIZER","TICKETING_EMAIL_TEST_RECIPIENTS"] as const;
export const ticketSecretFields = ["TICKETING_MP_CLIENT_SECRET","TICKETING_MP_WEBHOOK_SECRET"] as const;
export type TicketSettingKey = TicketFlag | typeof ticketPublicFields[number] | typeof ticketSecretFields[number];
