# Etapa 2 — composição dos painéis, carteira e navegação do evento

Esta integração reúne o hub do evento, um `AppShell` compartilhado pelos três perfis, a leitura da carteira do convidado separada da página e os estados de rota das áreas autenticadas. As URLs e as autorizações existentes permanecem nos serviços e layouts do servidor. A entrega está em branch/PR de revisão; não altera `master`, produção ou dados de usuários.

## Um shell, três configurações de navegação

`components/dashboard/app-shell.tsx` concentra a apresentação dos painéis: menu lateral recolhível, navegação móvel com diálogo e atalhos inferiores, cabeçalho, notificações fornecidas por cada perfil, aparência e menu de conta. Os adaptadores `AdminDashboardShell`, `OrganizerHeader` e `GuestDashboardShell` continuam recebendo apenas os dados já autorizados pelo layout correspondente. Sessões, bloqueio de contas, MFA administrativo, entitlement e consultas de organização não foram movidos para o cliente.

`app-shell-navigation.tsx` mantém as URLs de cada perfil e seleciona o destino ativo mais específico. O administrador possui seis grupos: Visão do negócio, Gestão comercial, Marketing, Usuários e conteúdo, Comunicação e Plataforma. O convidado só vê ingressos quando a flag existente está ativa. O organizador só vê Recebimentos quando a flag está ativa e o membro autenticado é proprietário ativo; a página de destino conserva a própria autorização.

`AppShellSearch` abre por Ctrl+K, Cmd+K ou pelo botão visível. A busca filtra exclusivamente o catálogo do perfil, aceita texto com ou sem acentos, oferece navegação por setas/Enter, anuncia resultados e devolve o foco ao fechar. O menu móvel usa o diálogo compartilhado com foco contido, fechamento por Escape e restauração do foco. Navegar fecha o diálogo; o estado não permanece aberto ao mudar a URL. O seletor de tema reutiliza a persistência em cookie e os contextos de portal da etapa 1.

Os fluxos de logout continuam usando `/api/auth`, `/api/organizador/auth` e `/api/guest/auth/session` conforme o perfil. A busca e os menus não criam permissões: seus links levam às mesmas rotas protegidas.

## Carteira como serviço e modelo de apresentação

`features/guest/server/guest-wallet.ts` expõe `getGuestWallet()` sem receber identificador de conta do chamador. O serviço deriva a identidade da sessão, verifica a flag e a conta ativa/verificada e aplica o `holderFilter` existente. Assim, ingressos transferidos seguem o titular atual, enquanto o histórico financeiro permanece limitado ao comprador autenticado e ao modo de marketplace atual.

As consultas de ingressos, histórico e espera mantêm os limites 100/50/50 e a ordenação. A disponibilidade preserva status do ingresso, evento ativo, configuração habilitada, cancelamento, término e pagamento aprovado sem revisão financeira. Um lote só é associado ao ingresso quando o seu `eventId` coincide, mesmo que ambos os eventos estejam entre os resultados. O modelo público contém strings, números, booleanos e datas ISO; não envia documentos Mongo, dados privados de outro comprador, tokens nem códigos de entrada.

`features/guest/domain/guest-wallet.ts` define esse contrato sem depender de banco, Next ou React. `components/guest/guest-wallet-view.tsx` apresenta o resultado com os componentes existentes de ingresso, carteira, transferência, impressão e histórico. A página de `/convidado/ingressos` apenas compõe serviço, redirect/not-found e apresentação. Os textos e os critérios anteriores de uso do ingresso foram mantidos, incluindo o título separado de impressão.

## Estados de carregamento, indisponibilidade e erro

As três áreas possuem `loading.tsx` com indicador acessível e skeletons, `error.tsx` e `not-found.tsx` apoiados nos componentes compartilhados `AreaLoading`, `AreaNotFound` e `RouteError`. Mensagens de erro não reproduzem exceções, IDs de recursos ou diagnósticos do servidor. O retorno leva ao início do perfil; um recurso de outra organização apresenta a mesma indisponibilidade genérica de um recurso ausente.

`app/global-error.tsx` cobre falhas no layout raiz com seu próprio `html`, `body`, título e estilos de tokens. Não depende das fontes nem dos providers do layout que substitui. Os botões de recuperação usam `retry()`, contrato documentado da versão Next 16.4 instalada, que refaz a requisição e a renderização. Os guards dos layouts continuam anteriores ao conteúdo protegido; um fallback não concede acesso. As áreas não adicionam wrappers ou estados aos renderers públicos de convite.

## Hub do evento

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

Os testes de contrato verificam URLs, modalidades, IDs inválidos, eventos arquivados, capacidades próprias, entradas públicas e imports proibidos. Testes reais do ESLint confirmam que violações são reportadas pelo plugin. Os testes de orçamento cobrem limite, aumento, nomes e normalização de linhas; a integração mantém as 13 exceções nominais e reconta todos os componentes a cada execução.

A CI usa MongoDB 7 em replica set descartável, produção compilada com flags de ingresso desativadas e navegador contra fixtures sintéticas com flags explícitas. As jornadas do hub cobrem duas organizações, proprietário, gerente com permissão de portaria, acesso anônimo, RSVP, ingresso, arquivamento, URLs diretas, ausência de dados de organização alheia, navegação real, teclado, 1440/320 px, axe claro/escuro, editor e prévia sem cabeçalho.

O hub isolado em `d389d8491141c044e427a7072409eb948a04d91d` passou no run [48155860128](https://github.com/coddex-developer/conviteplus/actions/runs/48155860128): 143 testes unitários, uma suíte real MongoDB, build e 18 jornadas de navegador, além de lint, tipos e fronteiras. Esse resultado valida o incremento do hub; a composição posterior é validada separadamente no [PR #47](https://github.com/coddex-developer/conviteplus/pull/47).

Na composição, quatro testes nativos verificam a navegação por perfil, flags, preservação das URLs administrativas e seleção do caminho ativo. Os 22 testes nativos de carteira exercitam o serviço real com IO isolado: nenhum acesso a dados antes dos guards; titularidade e transferências; limites e escopos; estados de pagamento/evento; lote de outro evento; serialização e ausência de dados financeiros do comprador original nos cartões transferidos.

As jornadas adicionadas do shell verificam busca por teclado, navegação real, menus, notificações, tema, foco, seis grupos administrativos e ocultação de Recebimentos para gerente. As jornadas de fallback usam rotas reais com IDs ausentes, uma organização alheia e sessões anônimas. A lista completa roda em Chromium e WebKit, com axe nas áreas novas. A publicação não substitui a evidência de execução: os resultados finais e os artefatos ficam vinculados ao head correspondente no PR de integração.

O piloto de evento publicado (#42) e o painel administrativo (#43) possuem fixtures e jornadas próprias, além dos testes do hub. A integração conjunta mantém esses cenários e a preservação visual estrita de convites da etapa 0.

## Decisões e reversão

A autorização permanece server-side e cada destino conserva seu guard. A apresentação agora é compartilhada, enquanto os três adaptadores mantêm seus contextos de sessão e dados próprios. A organização por feature começa pelos contratos extraídos e suas fronteiras executáveis; módulos legados não movidos não são contabilizados como migrados.

Reversão: os incrementos de composição podem ser revertidos em Git sem migração de banco. A extração da carteira não altera seu esquema nem seus endpoints. O hub pode ser retirado do layout de contexto, e os adaptadores de apresentação podem voltar ao commit anterior mantendo os guards. Os auditores e testes podem permanecer; não há configuração de produção associada.
