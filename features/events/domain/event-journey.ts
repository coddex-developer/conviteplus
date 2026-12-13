export type EventJourneyInput = {
  id: string; ticket: boolean; archived: boolean; ended: boolean;
  publication: "draft" | "published" | "paused" | "expired" | "archived";
  detailsReady: boolean; coverReady: boolean; ticketsEnabled?: boolean; reviewed?: boolean; salesClosed?: boolean; cancelled?: boolean;
};
export function eventJourney(input: EventJourneyInput) {
  const base = `/organizador/eventos/${input.id}`;
  if (input.archived) return { title: "Este evento está arquivado", description: "Consulte os resultados ou use os detalhes para preparar um novo rascunho.", action: "Ver ações do evento", href: `${base}#event-overview-actions`, checklist: [] };
  if (input.cancelled) return { title: "Evento cancelado", description: "Acompanhe os participantes e o andamento dos pedidos no histórico.", action: "Acompanhar participantes", href: `${base}/ingressos/participantes`, checklist: [] };
  if (input.ended) return { title: "Como foi o seu evento?", description: input.ticket ? "Veja as entradas registradas e prepare a comunicação depois do evento." : "Veja as respostas recebidas e prepare a comunicação depois do evento.", action: "Ver ações do evento", href: `${base}#event-overview-actions`, checklist: [] };
  const checklist = input.ticket ? [
    { label: "Informações e imagem", complete: input.detailsReady && input.coverReady, href: `${base}/editar` },
    { label: "Inscrições e lotes configurados", complete: input.ticketsEnabled === true, href: `${base}/ingressos` },
    { label: "Revisão dos ingressos concluída", complete: input.reviewed === true, href: `${base}/ingressos` },
  ] : [
    { label: "Data, horário e local definidos", complete: input.detailsReady, href: `${base}/editar` },
    { label: "Imagem enviada", complete: input.coverReady, href: `${base}/editar` },
    { label: "Convite publicado e com cobertura ativa", complete: input.publication === "published", href: `${base}/editar` },
  ];
  if (input.ticket && input.publication === "paused") return { title: "A página do evento está fora do ar", description: "Novas inscrições estão pausadas. Os ingressos emitidos e a portaria continuam disponíveis.", action: "Revisar publicação", href: `${base}/ingressos`, checklist };
  if (input.ticket) return input.ticketsEnabled
    ? { title: input.salesClosed ? "Inscrições encerradas" : "Acompanhe suas inscrições", description: input.salesClosed ? "A lista de participantes e a portaria continuam disponíveis para a operação do evento." : "Consulte participantes, acompanhe pedidos e revise os detalhes de venda.", action: "Ver participantes", href: `${base}/ingressos/participantes`, checklist }
    : { title: "Prepare suas inscrições", description: "Configure a capacidade, os lotes e as regras. Revise tudo antes de abrir as inscrições.", action: "Configurar ingressos", href: `${base}/ingressos`, checklist };
  if (input.publication === "expired") return { title: "Confira a cobertura da publicação", description: "A publicação está indisponível. Confira os benefícios e escolha como continuar.", action: "Ver assinatura e créditos", href: "/organizador/assinatura", checklist };
  if (input.publication === "paused") return { title: "Seu convite está pausado", description: "Revise os detalhes e retome a publicação quando estiver pronto.", action: "Revisar convite", href: `${base}/editar`, checklist };
  if (input.publication === "published") return { title: "Acompanhe quem vem", description: "Seu convite está publicado. Veja as respostas e envie um aviso quando precisar.", action: "Ver confirmações", href: `${base}/confirmacoes`, checklist };
  return { title: "Seu rascunho está esperando por você", description: "Complete os detalhes, confira a prévia e escolha publicar quando estiver pronto.", action: "Continuar convite", href: `${base}/editar`, checklist };
}
