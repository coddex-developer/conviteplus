export const statusMap={
 order:{creating:["info","Criando"],pending:["warning","Pagamento pendente"],review:["warning","Em análise"],approved:["success","Aprovado"],refunded:["neutral","Reembolsado"],charged_back:["danger","Contestação"],in_mediation:["warning","Em mediação"],expired:["neutral","Expirado"]},
 ticket:{reserved:["warning","Reservado"],issued:["success","Emitido"],used:["info","Utilizado"],cancelled:["danger","Cancelado"]},
 event:{draft:["neutral","Rascunho"],published:["success","Publicado"],unpublished:["neutral","Fora do ar"],archived:["neutral","Arquivado"],cancelled:["danger","Cancelado"]},
 subscription:{inactive:["neutral","Inativa"],pending:["warning","Pendente"],active:["success","Ativa"],past_due:["danger","Em atraso"],cancellation_scheduled:["warning","Cancelamento agendado"],cancelled:["neutral","Cancelada"],expired:["neutral","Expirada"],suspended:["danger","Suspensa"]},
 invitation:{pending:["warning","Aguardando resposta"],confirmed:["success","Confirmado"],maybe:["info","Talvez"],declined:["danger","Não vai"]},
} as const;
export type StatusDomain=keyof typeof statusMap;
export function statusPresentation(domain:StatusDomain,status:string):readonly [string,string]{
 const map=statusMap[domain] as Record<string,readonly [string,string]>;
 return Object.hasOwn(map,status)?map[status]:["neutral","Estado desconhecido"];
}
