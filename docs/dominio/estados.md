# A1 — Estados e invariantes

Baseline de schemas e código em master 72f3fa0. As listas persistidas abaixo são confirmadas; transições e papéis devem ser caracterizados nos serviços antes de criar guardas novos.

| Entidade | Estado existente | Rótulos e pontos de verificação |
|---|---|---|
| Evento | published, archivedAt, ticketingMode; estado efetivo draft/published/paused/expired/archived | Rascunho, publicado, despublicado, expirado, arquivado. Encerramento RSVP e cancelamento de ingresso são dimensões distintas |
| Publicação | active, suspended, expired, revoked | Cobertura vinculada a plano ou pacote; saldo de crédito avulso não expira, novas publicações avulsas duram 30 dias desde a ativação. Atualização não reinicia o prazo. |
| Convite individual | IndividualInvitationDB; não presumir enum de ciclo de vida | Mapeamento de criado/enviado/aberto/respondido/expirado/revogado ainda proposto |
| RSVP | pending, confirmed, maybe, declined | Pendente, vou, talvez, não vou; mudanças respeitam prazo e limite total |
| Pedido ingresso | creating, pending, review, approved, refunded, charged_back, in_mediation, expired | Não emitir com base em retorno de navegador; verificar provedor, idempotência e capacidade |
| Ingresso | reserved, issued, used, cancelled | Reservado, válido, utilizado, cancelado; autorização e atomicidade no check-in |
| Assinatura | inactive, pending, active, past_due, cancellation_scheduled, cancelled, expired, suspended | Renovação auditada; preservar direitos já adquiridos |
| Crédito | Ledger e saldos, não um novo enum | Disponível/consumido/liberado são estados conceituais; verificar alocação e histórico |
| Reembolso | none, requested, submitting, review, confirmed | Não declarar estorno concluído sem confirmação do provedor |
| Chamado | open, answered, resolved | Aberto, respondido, resolvido; reabertura usa o comportamento atual |

Atores propostos por ação: proprietário/gestor autorizado para evento, convidado autenticado para RSVP e titularidade, trabalhador autorizado para portaria, serviço verificado para pagamentos/reembolsos, solicitante e equipe para suporte. A tabela não concede autorização. Validar as transições permitidas e inválidas com testes reais (incluindo concorrência, isolamento entre organizações e efeitos no ledger). Não alterar status persistidos por conveniência visual.
