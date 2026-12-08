# Etapa 2 — contrato de arquitetura e navegação do evento

Status: preparação independente, sem integração com runtime. A base é master; os PRs #39 (rede de segurança), #40 (design system), #42 (evento) e #43 (admin) continuam separados. A autorização do proprietário permite preparar a próxima etapa; não substitui os gates técnicos. Em 08/12/2026, os CIs 48130256456 e 48131315607 ainda estavam em execução.

## Plano e limites

- Mapear destinos existentes de evento e responsabilidades antes de criar um layout compartilhado.
- Manter todas as URLs, redirects, sessões, escopos, flags e permissões atuais.
- Preparar um contrato puro de navegação; nenhum import dele na aplicação nesta entrega.
- O futuro AppShell deve receber dados serializáveis; consultas e verificações continuam server-side.
- Não unificar autorização de portaria com proprietário de ingressos; são permissões diferentes.
- Risco principal: menu revelar destinos indevidos, redirecionamento circular ou interferir no estúdio/impressão. Mitigar com matriz de autorização, testes de links e escopo.
- Rollback: reverter apenas os arquivos desta preparação; não há dados ou configuração a migrar.

## Observações verificadas no código

O layout autenticado do organizador chama requireOrganizerPage, consulta organização, cobrança, usuário e assinatura, e monta OrganizerHeader e SubscriptionReminder. O admin valida hasValidAdminSession antes de AdminDashboardShell. O convidado valida sessão e conta antes de GuestDashboardShell. Não substituir esses guards por uma checagem client-side.

As 14 páginas no segmento /organizador/eventos/[id] foram conferidas contra os arquivos de página e o inventário da etapa 0. Os destinos a seguir continuam exatamente os mesmos. Agrupamento é de apresentação, não concessão de autorização.

| Sufixo existente | Destino no futuro hub | Condições atuais a preservar |
|---|---|---|
| (raiz) | Visão geral | Evento escopado; redireciona ingressos quando flag ativa, proprietário ativo e evento não arquivado |
| editar | Configurações / editar | Evento escopado; arquivado redireciona; estúdio distinto por modalidade |
| personalizar | Convite | Redirect existente para editar; manter o endereço antigo |
| visualizar | Convite / prévia | Evento escopado; ingresso publicado abre página pública, caso contrário volta a ingressos |
| convidados | Convidados | Sessão, ID válido, serviço de presença escopado; ações individuais dependem da flag |
| confirmacoes | Convidados | Sessão, ID válido e serviço escopado |
| presentes | Convidados | Evento escopado; arquivado não permite alterações |
| imprimir | Convidados / imprimir | Sessão, ID válido, escopo, cobertura/entitlement; preservar composição de impressão |
| emails | Comunicação | Evento escopado, histórico existente |
| aviso | Comunicação | Evento escopado, autorização das APIs permanece |
| modelos | Comunicação | Evento escopado; modalidade ingresso redireciona para ingressos |
| ingressos | Vendas | Flag TICKETING_EXPERIMENTAL, proprietário ativo, ingresso não arquivado |
| ingressos/participantes | Participantes | Flag, proprietário ativo, ingresso não arquivado; consultas de pedidos e lotes escopadas |
| portaria | Portaria | Flag, mayCheckIn, evento da organização e não arquivado; não exige proprietário por si só |

## Separação proposta

- features/invitations: schema, renderer e editor; preservar InvitationDesign e invite-scope.
- features/rsvp: presenças, convidados, acompanhantes e presentes.
- features/ticketing: domínio puro, consultas/serviços server-side, UI de venda e portaria.
- features/billing: planos, créditos e cobranças da plataforma; não misturar com recebimentos de ingressos.
- features/accounts, features/notifications, features/support, features/platform: responsabilidades respectivas.
- shared/ui e shared/lib: primitivos e utilidades sem dependência de domínio.
- app: composição e adaptação das rotas existentes; sem migração em massa.

Antes da integração, usar um contrato de navegação com modalidade e capacidades calculadas no servidor. A UI nunca concede acesso. Oculte destinos sem capacidade, mas preserve guard de cada rota mesmo que ela esteja oculta. A visualização de impressão e o estúdio precisam de layout apropriado, não de cabeçalho obrigatório duplicado. Não criar rota Financeiro do evento fictícia: a área existente /organizador/ingressos/recebimentos é organizacional e só deve aparecer com permissão verificada.

## Aceite antes de ativar

1. Etapas 0 e 1 verificadas e conflitos com pilotos aprovados resolvidos.
2. Testes de contrato de URLs, modo RSVP/ingresso, ID inválido, permissões de proprietário/portaria e estado arquivado.
3. Testes reais com duas organizações, acesso direto sem autorização, redirects e volta ao contexto.
4. Desktop 1440 e mobile 320/390, claro/escuro, teclado, axe, impressão e prévia isolada.
5. Executar lint, typecheck, unidade, MongoDB isolado, Playwright e build. Nenhum desses comandos foi executado nesta preparação.
6. Integrar primeiro o hub de evento, depois extrair AppShell e serviços por PR pequeno. Consultar documentação local do Next antes de alterar layouts.

## ADR — fronteira de navegação

Decisão: manter rotas e autorização server-side, introduzir inicialmente apenas catálogo de destinos e agrupamentos puros. Alternativas rejeitadas neste incremento: mover páginas de uma vez, transformar o menu em controle de acesso ou substituir os três shells por um componente global imediatamente. Consequência: nenhum impacto na aplicação até integração explícita; algum código de navegação permanece duplicado temporariamente. Não houve alteração em pagamentos, convites publicados, produção ou master.
