# Relatório das etapas 0–4 do ConvitePlus

## Entrega e critério de encerramento

O [PR #47 — integração das etapas 0–4](https://github.com/coddex-developer/conviteplus/pull/47) reúne a referência visual e os testes, os controles e o tema compartilhados, a arquitetura dos painéis, os contratos das 129 rotas e a revisão defensiva de segurança. Os PRs de cada etapa continuam disponíveis para revisão separada. A branch de integração inclui também o diagnóstico e as prévias originais do PR #41 e os pilotos funcionais dos PRs #42 e #43.

Os checks do **head do PR #47** são o registro definitivo da validação conjunta. Um teste local, um run histórico ou a aprovação de uma branch isolada não substitui essa execução. O encerramento exige todos os gates abaixo verdes, incluindo a comparação RGBA exata das 70 capturas históricas. O estado de revisão e os links dos runs finais estão no corpo do PR, evitando atribuir a um commit os resultados de outro.

Esta entrega é de código, documentação e testes. Não inclui merge em `master`, deploy, alteração de dados ou segredos de produção, habilitação de cobrança, envio de mensagens reais ou configuração do firewall da hospedagem.

## Antes e depois

As medidas iniciais vêm de [baseline-medida.json](../audit/baseline-medida.json); os números por arquivo são sinais de código, não quantidades de telas. Os auditores executados no CI produzem a medição da versão integrada.

| Item | Situação inicial medida | Resultado implementado e evidência |
|---|---|---|
| Controles HTML fora das primitivas | Botões em 62 arquivos, inputs em 54, selects em 10 e textareas em 9 | Migração de 318 ocorrências em 85 arquivos; inventário AST e ESLint recusam qualquer controle cru fora de `components/ui`, incluindo controles ocultos. Os novos controles de MFA e privacidade seguem a mesma regra. |
| Confirmações nativas | 10 usos de `window.confirm` | Confirmação compartilhada com foco, cancelamento explícito e bloqueio de confirmações sobrepostas; regra `no-alert` no CI. |
| Tema | Blocos de cor legados, sem seletor persistido | Tema claro/escuro/sistema, cookie validado no servidor, resolução de sistema por CSS antes da primeira pintura e tokens herdados nos portais. O convite preserva sua paleta própria. |
| CSS global | Um arquivo de 2.936 linhas | Imports ordenados de módulos com manifesto de preservação byte a byte; fundação compartilhada e estilos de controles em arquivos próprios. CSS histórico necessário à compatibilidade não foi removido sem prova de desuso. |
| Fontes no layout raiz | Oito famílias | Outfit para interface, Montserrat para títulos e Geist Mono para identificadores. As cinco famílias usadas na personalização são definidas uma vez e carregadas no renderer, na resposta e no seletor do estúdio. |
| Navegação dos perfis | Três estruturas de painel separadas | Um `AppShell` com configuração por perfil, sidebar, drawer móvel, atalhos, busca por Ctrl/Cmd+K, aparência, perfil e notificações existentes. As decisões de autorização continuam nos serviços do servidor. |
| Navegação do evento | Cerca de 13 rotas sem layout de contexto | Catálogo de 14 destinos existentes, agrupados por tarefa e filtrados por modalidade/capacidade. Editar, prévia e impressão conservam suas composições próprias. |
| Carteira do convidado | Consultas e regras de elegibilidade dentro de `page.tsx` | Serviço `getGuestWallet`, view-model serializável e apresentação separada; testes cobrem titular atual, transferências, conta verificada, pagamento aprovado e isolamento de lote/evento. |
| Fronteiras e tamanho | Acoplamentos sem gate de dependência | Regras AST/ESLint para `features` e `shared`; componentes novos limitados a 400 linhas e 13 exceções legadas nominais sem aumento silencioso. |
| APIs | 129 arquivos com padrões de transporte diferentes | Os mesmos 129 arquivos cobertos por contratos; 193 métodos e 97 operações JSON no inventário/OpenAPI, incluindo privacidade e MFA financeiro da etapa 4. |
| Runner unitário | Suítes avaliavam TypeScript por carregadores manuais | Importações nativas pelo Vitest, alias `@/` e mocks nos limites de IO; casos de caracterização e segurança preservados. MongoDB e Playwright mantêm seus runners próprios. |
| Segurança | Cabeçalhos, origem, upload e controles operacionais parciais | Matriz dos doze requisitos em [review.md](../security/review.md), com implementações, testes, decisões de compatibilidade e runbooks. |

O inventário inicial também conta cores de desenhos, impressão, logotipos e personalização. Essas ocorrências não equivalem automaticamente a violações do tema do aplicativo. O gate de cores verifica o contexto e mantém exceções concretas para conteúdo protegido; não usa uma exclusão genérica de toda a aplicação ou de todo o estúdio.

## O que cada etapa entrega

### Etapa 0 — referência e caracterização

A matriz executou **3.828 cenários e 10.208 capturas**, com todos os onze efeitos e sem ausência no relatório de completude. O [manifesto](../audit/matrix-closure.json) identifica os runs de origem. A inspeção manual foi por amostra representativa, conforme o documento mestre revisado; esses números não significam revisão humana individual de dez mil imagens. O efeito mágico tem caracterização separada com movimento controlado e preferência por movimento reduzido.

A referência histórica de 70 PNGs foi preservada na tag `audit-visual-reference-2781c3f`. O ZIP tem SHA-256 `2408d74e4a206bc866d04d2917abdefcd577ea69c1552b7c7daf1d9323df2167`. Seu conteúdo foi recuperado, verificado e reproduzido pelo código e pelo harness originais: **70/70 imagens exatamente iguais**. Esse replay não é usado como aprovação automática do candidato atual. A CI da integração compara o candidato com o arquivo histórico sem máscara, tolerância, rebaseline ou seleção de uma tentativa favorável.

Há medições iniciais de bundle por rota, LCP/CLS observado localmente e carga concorrente em MongoDB descartável. São diagnósticos de CI, não uma certificação de capacidade ou desempenho em rede móvel real. Fontes: [fechamento da etapa 0](ETAPA-0-fechamento.md), [bundle](../audit/route-bundle-baseline.md), [desempenho](../audit/panel-performance-baseline.md) e [carga](../audit/ticketing-load-baseline.md).

### Etapa 1 — fundação de interface

Os controles compartilhados preservam `name`, `form`, `required`, estado controlado, opções desativadas, teclado, referência, reset e `FormData`. O seletor usa popup acessível e um proxy nativo para o contrato de formulário. A comparação entre o valor exibido e o valor realmente enviado detectou e corrigiu o reset de selects controlados.

O tema é aplicado pelo servidor e compartilhado por painéis e portais. A ilha do convite mantém seu DOM, sua personalização e seus ícones de compatibilidade. Os adaptadores protegidos não introduzem wrappers nem novas regras de negócio. Os componentes legados sem consumidores foram removidos; a aplicação usa Lucide e mantém o markup histórico necessário dos ícones protegidos em um componente interno.

Os testes incluem contrastes dos tokens, formatos, calendário, horário, catálogo, formulários, upload, confirmação, preferência de tema e acessibilidade. A branch da etapa 1 passou 24 testes de navegador em Chromium/WebKit e 17 unitários no checkpoint `81c8207`; os complementos da integração têm seus próprios checks no PR #47. Detalhes: [fechamento da etapa 1](ETAPA-1-fechamento.md) e [ADR de fontes](../decisions/0003-fontes-por-escopo.md).

### Etapa 2 — composição, dados e navegação

O `AppShell` é uma composição de apresentação. Cada adaptador recebe somente os dados e capacidades já autorizados do perfil correspondente. Os destinos administrativos foram agrupados sem eliminar URLs; a busca e o menu apresentam apenas as opções do perfil. Recebimentos do organizador continuam dependentes da configuração de ingressos e do vínculo ativo de proprietário.

O hub do evento calcula suas capacidades no servidor e conserva os guards de cada destino. A extração da carteira mantém os filtros de titularidade atual e a elegibilidade financeira. Estados de carregamento, erro e página ausente têm componentes compartilhados e retorno ao contexto da área; o erro global segue a convenção da versão instalada do Next.

Os limites de dependência são executáveis, inclusive em imports dinâmicos literais e entradas públicas das features. A migração para `features` é gradual, como determina o plano; não se declara que todos os módulos legados foram movidos. As 13 exceções de tamanho são justificadas individualmente no [ADR 0002](../decisions/0002-component-size-exceptions.md), com teto exato e condição de retirada. Elas não dispensam autorização, testes ou sanitização. Detalhes: [arquitetura](ETAPA-2-arquitetura.md).

### Etapa 3 — contratos HTTP

Os contratos padronizam autenticação, origem, limite real em bytes, validação, rate limit, request ID e erros seguros. Protocolos que dependem de bytes assinados, redirects, streams, downloads, HEAD ou respostas do provedor mantêm seus formatos próprios documentados. Não se transforma um webhook em uma mutação autenticada por cookie nem se exige origem de cron.

O inventário é gerado do código e exige cobertura de todas as exportações. O OpenAPI registra os schemas estruturais; refinamentos de negócio permanecem identificados como validação em runtime. Idempotência, auditoria transacional, paginação e consumo de provas de autenticação possuem caracterização de concorrência e rollback. Fonte: [inventário e contratos](../api-inventory.md).

### Etapa 4 — segurança defensiva

Foram implementados MFA TOTP administrativo, recuperação de uso único, bloqueio progressivo, invalidação por versão de credencial/fator e reautenticação recente. O organizador possui um autenticador financeiro separado para reembolsos, cancelamento de evento, conexão do recebedor, alterações de assinatura e cancelamento de compromissos pendentes. A confirmação rotaciona a sessão, conserva o login primário e seu vencimento e autoriza operações por quinze minutos. Recuperação exige novo cadastro e não libera dinheiro sozinha. OAuth preserva state vinculado ao navegador e PKCE; a autoridade do provedor sobre o e-mail limita o vínculo automático de contas.

Uploads passam por decode/regravação com Sharp, limites de tamanho/pixels/frames, remoção de metadados e recibos de propriedade. Webhooks usam correlação assinada, recibos duráveis e leases, preservando a conciliação financeira idempotente. Novas autorizações de reembolso em lote registram a prova de MFA que autorizou a decisão; obrigações legadas já autorizadas conservam seus controles existentes. A portaria mantém consumo atômico online e acrescenta auditoria de entrada manual, sinais de recusas e validade/revogação de permissões.

Exportação e encerramento de conta exigem autenticação recente explícita. A exclusão é transacional e não elimina obrigações financeiras para se tornar elegível. Produtores de notificações, RSVP, atendimento e ingresso disputam os mesmos registros usados no encerramento; comunicações aceitas pelo SMTP antes da exclusão não podem ser recolhidas. As filas de descarte e regras de retenção estão documentadas.

O checkpoint isolado `93d6328` passou **217 testes unitários, 9 verificações de integração, 2 percursos de CSP em observação e 32 testes de navegador com enforcement**. Seus artefatos confirmam, por navegador, 257 probes HTTP, 372 requisições para 141 operações privadas, 35 negativas entre organizações e nove cenários de portaria, sem falhas. Gitleaks examinou 804 commits e a árvore desse checkpoint; os relatórios redigidos estavam vazios. A integração repete os gates sobre o código composto.

## Validação conjunta obrigatória

| Gate | Condição de aprovação |
|---|---|
| Inventários | Rotas, métodos e schemas atualizados; nenhum controle HTML fora das primitivas; nenhuma violação de cores não protegidas. |
| Tipos e lint | Typecheck completo, ESLint, fronteiras e orçamento de componentes aprovados. |
| Unitários | Todas as suítes nativas Vitest aprovadas, incluindo navegação, carteira, segurança e comportamento existente. |
| MongoDB | Suítes reais em replica set descartável, com concorrência, consumo único, rollback, isolamento, propriedade de imagens e privacidade. |
| Produção compilada | Build com CSP em observação e novo build com a política compatível aplicada. |
| Navegadores | Chromium desktop e WebKit móvel: pilotos, menus, atalhos, formulários, tema, hub, publicação/RSVP, fontes, carteira, matrizes de autorização, erros e acessibilidade. |
| Preservação visual | Conjunto exato de 70 arquivos históricos; mesmas dimensões e todos os pixels RGBA iguais. |
| Supply chain | Audit, CodeQL e scan de árvore/histórico aprovados; dependências diretas e Actions fixadas. |

O ambiente local recusou a inicialização do MongoDB com `open: Operation not permitted`; esse ensaio não foi contado como sucesso. A evidência de banco provém do replica set real e descartável no GitHub Actions. Navegador local com outra revisão também não substitui o Chromium/WebKit fixados no CI.

## Decisões, riscos e limites operacionais

- **CSP e PPR:** a política aplicada permite o bootstrap inline e os estilos necessários ao runtime existente; handlers inline são bloqueados. A candidata mais restrita permanece em observação. Não se declara uma política estrita com nonce que o PPR atual não oferece.
- **Compatibilidade:** imagens HTTPS históricas e permissões antigas sem prazo não são invalidadas em massa. Novas gravações seguem as regras reforçadas; renovar a permissão estabelece prazo.
- **MFA e chaves:** a implantação exige configurar a chave independente de criptografia conforme o runbook e completar o cadastro do fator. Sessões administrativas legadas deixam de representar uma sessão com MFA válido.
- **Auditoria:** o modelo bloqueia alterações e exclusões por operações da aplicação. A proteção não equivale a imutabilidade contra acesso privilegiado direto ao banco.
- **Privacidade:** registros financeiros e contratuais preservados não recebem um prazo legal inventado pelo código. A remoção de fotos pessoais usa fila; ativos organizacionais compartilhados seguem a política documentada.
- **Homologação:** os testes usam contas e dados sintéticos. Câmera física, leitores de tela em dispositivos reais, provedores reais de pagamento/e-mail, infraestrutura e dados de produção exigem suas validações operacionais próprias.

Esses limites e os procedimentos de implantação, rotação, privilégio mínimo e recuperação excepcional estão em [docs/security/operations.md](../security/operations.md), [autenticação](../security/authentication.md), [privacidade](../security/privacy.md), [uploads](../security/uploads.md) e [pagamentos/portaria](../security/payments-and-gate.md).

## Revisão, reversão e próximas etapas

Os PRs individuais são [#39](https://github.com/coddex-developer/conviteplus/pull/39), [#40](https://github.com/coddex-developer/conviteplus/pull/40), [#41](https://github.com/coddex-developer/conviteplus/pull/41), [#42](https://github.com/coddex-developer/conviteplus/pull/42), [#43](https://github.com/coddex-developer/conviteplus/pull/43), [#44](https://github.com/coddex-developer/conviteplus/pull/44), [#45](https://github.com/coddex-developer/conviteplus/pull/45) e [#46](https://github.com/coddex-developer/conviteplus/pull/46). O [PR #47](https://github.com/coddex-developer/conviteplus/pull/47) é o ponto de revisão da composição completa.

A reversão é por commits de código. Ela deve preservar recibos financeiros, registros de auditoria e dados de usuário; não requer apagar coleções para desfazer a apresentação. Scripts de índices e decisões de produção permanecem sujeitos ao runbook existente. Nenhuma cobrança ou entrega externa é usada como teste de rollback.

Depois da revisão dos PRs e da implantação autorizada separadamente, os próximos trabalhos do plano são as etapas 5 e 6: expansão de UX por famílias de páginas, homologação com pessoas dos perfis correspondentes, desempenho em condições representativas, observabilidade e PWA/portaria. Os dois pilotos incluídos aqui são revisão interna e testes automatizados; não são apresentados como estudo de uso com participantes externos.
