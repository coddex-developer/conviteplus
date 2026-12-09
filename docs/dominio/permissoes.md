# A1 — Matriz de permissões (proposta para revisão)

Confirmado no schema atual: OrganizationMemberDB.role aceita owner e manager; TicketGatePermissionDB é separado. Admin e convidado possuem sessões próprias. Verificado em c0d11b6: lib/admin-auth.ts exige sessão admin, configuração administrativa presente e UserDB com role admin, login configurado e active true. TicketGatePermissionDB vincula eventId, organizationId e userId, com active e standalone; isso é evidência do schema, não uma autorização isolada. Não se pode deduzir autorização de um nome de papel; as guardas de cada rota devem ser revisadas.

| Papel | Escopo proposto | Ações esperadas, sujeitas à regra existente |
|---|---|---|
| Owner | Própria organização | Gerir eventos, equipe, finanças e configurações autorizadas |
| Manager | Própria organização | Manter permissões atuais; edição e operação conforme guardas verificadas |
| Portaria | Evento expressamente autorizado | Ler/validar ingresso; sem finanças nem edição |
| Convidado | Própria conta/ingresso e convite autorizado | RSVP, carteira, transferência e suporte |
| Admin | Plataforma | Operação e auditoria; ações sensíveis registradas e autorizadas |
| Financeiro (futuro) | Organização | Acesso financeiro explícito, sem ampliação implícita |
| Comunicação (futuro) | Organização/evento | Mensagens e relatórios, sem acesso financeiro |

Política futura can(actor, action, resource): negar por padrão; confirmar sessão, papel, escopo, propriedade, permissão específica, flags e estado do recurso. Não confundir autorização com esconder botão. Testar owner/manager atuais antes de centralizar guardas; nenhum papel novo está implementado. Testes devem cobrir sessão inválida, organização alheia, revogação de portaria, acesso administrativo, titularidade e separação test/production.
