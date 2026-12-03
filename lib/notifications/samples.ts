/** Dados fictícios usados apenas em prévias e testes administrativos; nunca em envios reais. */
export const SAMPLE_PAYLOAD: Record<string, unknown> = {
  eventId: "000000000000000000000000",
  orderId: "000000000000000000000000",
  eventName: "Aniversário da Ana",
  planName: "Plano exemplo",
  amountCents: 4990,
  refundedAmountCents: 1500,
  kind: "package",
  credits: 1,
  publication: "published",
  scheduled: true,
  validUntil: "2030-01-31T12:00:00.000Z",
  expiresAt: "2030-01-31T12:00:00.000Z",
};
