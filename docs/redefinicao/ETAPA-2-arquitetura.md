# Etapa 2 — arquitetura e navegação do evento

O hub de evento está integrado ao runtime nesta branch. O layout de `/organizador/eventos/[id]` calcula o contexto no servidor e passa somente nome, ID, estado arquivado e links serializáveis à UI. As URLs existentes, os guards das páginas e a composição dos editores, da prévia e da impressão foram preservados. Esta entrega não altera `master`, produção ou dados de usuários.

## Comportamento entregue

`features/events/domain/event-navigation.mjs` contém o catálogo puro de 14 destinos. `features/events/server/event-hub.ts` consulta o evento no escopo da organização autenticada e calcula as capacidades usando os serviços existentes. `features/events/ui/event-hub.tsx` mostra o contexto, a volta à lista, a seção atual e os links disponíveis; nenhum link concede autorização.

A navegação tem nome acessível “Seções do evento”, distinto da navegação de retorno existente na página de detalhe. O cabeçalho permite quebra em telas estreitas e foco visível. A UI não é montada nos caminhos `editar`, `personalizar`, `visualizar` e `imprimir`; o CSS de impressão também omite o cabeçalho. Eventos arquivados expõem apenas a visão geral enquanto cada leitura adicional não possui contrato próprio.

| Sufixo existente | Seção | Condições preservadas |
|---|---|---|
| (raiz) | Visão geral | Evento escopado; redirect de ingresso permanece na página existente |
| editar | Configurações | Evento não arquivado; estúdio existente por modalidade |
| personalizar | Convite | Redirect legado preservado, sem link duplicado no menu |
| visualizar | Convite / prévia | Composição própria; regras existentes de publicação/modalidade |
| convidados | Convidados | Evento RSVP; serviço de presença continua escopado |
| confirmacoes | Convidados | Evento RSVP; serviço continua escopado |
| presentes | Convidados | Evento RSVP não arquivado; APIs preservadas |
| imprimir | Convidados / imprimir | Entitlement ativo ou cobertura válida do evento, conforme a rota |
| emails | Comunicação | Evento não arquivado; histórico existente |
| aviso | Comunicação | Evento não arquivado; autorização das APIs permanece |
| modelos | Comunicação | RSVP não arquivado; redirect existente para ingressos preservado |
| ingressos | Vendas | Flag experimental e proprietário ativo; ingresso não arquivado |
| ingressos/participantes | Participantes | Flag e proprietário ativo; consultas existentes escopadas |
| portaria | Portaria | Flag e `mayCheckIn`; ingresso não arquivado; permissão separada da propriedade |

Não foi criada uma rota fictícia de financeiro do evento. A área `/organizador/ingressos/recebimentos` é organizacional e permanece sob suas próprias permissões. A portaria avulsa também preserva seu fluxo próprio fora do segmento do organizador.

## Fronteiras executáveis

A estrutura gradual é `features/<feature>/{domain,server,ui}` com entrada pública `features/<feature>/index`. O plugin local do ESLint e o auditor AST verificam imports estáticos, reexports, imports dinâmicos literais e `require`:

- Domínio não depende de React, Next, banco, UI ou infraestrutura da aplicação.
- UI não importa modelos nem implementações server-side.
- Dependências entre features usam a entrada pública; imports internos atravessando outra feature falham.
- `shared` não depende de uma feature.
- A classificação inclui a própria entrada pública da feature, além dos subdiretórios, para não permitir escape por `features/events/index`.

O gate se aplica a `features` e `shared`. A aplicação legada continua atrás dos adaptadores existentes; não houve migração em massa para diretórios novos. `app` faz a composição de rotas. O adaptador server-side da feature pode reutilizar serviços de `lib`, mas seus dados serializados são o único contrato com a UI.

A separação futura permanece: invitations para renderer/editor/schema; RSVP para presenças e presentes; ticketing para venda e portaria; billing para cobranças da plataforma; accounts, notifications, support e platform para suas responsabilidades respectivas. Essa lista não declara módulos ainda não extraídos como migrados.

## Orçamento de componentes e ADR

`scripts/audit-component-size.mjs` examina arquivos TSX de `app`, `components`, `features` e `shared`. Componentes novos têm limite de 400 linhas. Treze componentes legados possuem exceções nominais, sem curingas e com teto exato que não pode crescer silenciosamente. O gate rejeita arquivos acima do teto, exceções inválidas ou ausentes e caminhos simbólicos.

A decisão e o motivo concreto de cada exceção estão em [ADR 0002](../decisions/0002-component-size-exceptions.md). Renderers de convite e formulários com estados acoplados não foram repartidos apenas para reduzir contagens antes da caracterização de seus contratos. Toda exceção possui escopo finito e condição de retirada. A composição das branches deve reexecutar o orçamento e resolver qualquer aumento; a exceção não é autorização automática para crescimento.

## Validação e evidência

Os testes de contrato verificam URLs, modalidades, IDs inválidos, eventos arquivados, capacidades próprias, entradas públicas e imports proibidos. Testes reais do ESLint confirmam que violações são reportadas pelo plugin. Os testes de orçamento cobrem limite, aumento, nomes e normalização de linhas; o inventário desta branch tem 279 componentes TSX e 13 exceções nominais.

A CI usa MongoDB 7 em replica set descartável, produção compilada com flags de ingresso desativadas e navegador contra fixtures sintéticas com flags explícitas. As jornadas do hub cobrem duas organizações, proprietário, gerente com permissão de portaria, acesso anônimo, RSVP, ingresso, arquivamento, URLs diretas, ausência de dados de organização alheia, navegação real, teclado, 1440/320 px, axe claro/escuro, editor e prévia sem cabeçalho.

O run `48149908561` confirmou typecheck, fronteiras, ESLint, unidade, transações MongoDB e build; as jornadas detectaram um nome acessível duplicado entre o hub e a navegação legada na captura móvel (17/18 testes passaram). O nome foi corrigido e os seletores foram escopados ao hub. A CI do commit seguinte e a CI conjunta das etapas são os gates finais; este documento não transforma uma execução anterior vermelha em aprovação.

O piloto de evento publicado (#42) e o painel administrativo (#43) possuem fixtures e jornadas próprias, além dos testes do hub. A integração conjunta mantém esses cenários e a preservação visual estrita de convites da etapa 0.

## Decisões e reversão

A autorização permanece server-side e cada destino conserva seu guard. Os três shells de organizador, admin e convidado não foram fundidos neste incremento: exigem contextos de sessão diferentes e seguem caracterizados separadamente. A migração por feature começa no hub, com fronteiras executáveis, sem mover todas as páginas de uma vez.

Reversão: retirar o layout de contexto e os arquivos da feature restitui a navegação anterior. Os auditores e testes podem permanecer; não há migração de banco nem configuração de produção associada.
