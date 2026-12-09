# Etapa 5 — mapa e aceitação do organizador

Base de trabalho: `865f472`. Mapa registrado antes das alterações. A revisão considera cada destino, além do layout compartilhado. Estúdio, edição, prévia, checkout e portaria pertencem às frentes coordenadas em paralelo.

## Mapa de tarefas e composição

| Rota / família | Objetivo e ação principal | Conteúdo e destino | Celular | Desktop | Lacuna observada antes da edição |
| --- | --- | --- | --- | --- | --- |
| `/organizador` | Preparar o próximo evento; criar quando necessário | Agenda por data, rascunhos em edição, confirmações → evento; benefícios → assinatura | Próximo evento e rascunhos antes dos indicadores | Agenda principal e resumo secundário | “Próximos” vinha ordenado por criação; hero ocupava a primeira tela |
| `/organizador/eventos` | Localizar e abrir um evento | Busca, estado, modalidade e paginação → hub; criação → novo | Busca e filtros rotulados, lista legível | Lista comparável e resumo do resultado | Busca só na página atual; estado não persistia na URL |
| `/eventos/novo` | Escolher modalidade e criar rascunho | Convite → estúdio; ingressos → criação com lotes | Uma opção por linha | Opções lado a lado | Manter explicação de rascunho e volta à lista; formulários em ownership separado |
| `/eventos/[id]` | Entender situação e próximo passo | Checklist de publicação, respostas/participantes, comunicação e relatório | Ação seguinte antes dos detalhes | Resumo, checklist e destinos por tarefa | Ingressos redirecionavam à gestão; faltavam checklist e relatório |
| `/eventos/[id]/convidados` | Consultar lista e adicionar convidado | Busca/resposta → mesma lista; impressão/exportação → arquivo | Filtros em uma coluna; pessoa e estado primeiro | Filtros e lista com detalhes expansíveis | Sem filtro persistente; vazio repetido; impressão exige benefício próprio |
| `/eventos/[id]/confirmacoes` | Decidir pedidos e acompanhar respostas | Pendências → aceitar/recusar; contagens → convidados filtrados | Pendências antes das contagens | Resumo e lista de decisões | Contagens sem destino; estado vazio pouco orientativo |
| `/eventos/[id]/presentes` | Preparar presentes e acompanhar reservas | Itens, reservas e recebimento → editor já autorizado | Itens e ação de adicionar | Lista com gestão contextual | Texto incorreto e retorno genérico; manter limites de reserva |
| `/eventos/[id]/emails` | Ver resultado dos envios | Estado e cursor URL; falhas → aviso/modelos | Estado e destinatário primeiro | Histórico comparável | Explicação de aceitação correta; reforçar caminhos de ação e retorno |
| `/eventos/[id]/aviso` | Enviar mensagem aos destinatários elegíveis | Seleção, prévia e envio → histórico | Etapas curtas e resumo de selecionados | Formulário e prévia | Componente compartilhado; confirmar elegibilidade de inscritos e capacidade de envio |
| `/eventos/[id]/modelos` | Preparar mensagens de resposta | Modelos de e-mail → prévia/aviso | Seções editáveis | Editor e variáveis | Não confundir modelos de mensagem com modelos de convite |
| `/eventos/[id]/imprimir` | Preparar lista para uso autorizado | Lista → impressão; retorno → convidados | Prévia com rolagem própria | Tabela imprimível | Preservar gate de benefício e CSS de impressão |
| `/eventos/[id]/ingressos` | Acompanhar inscrições e vendas | Lotes, cupons, equipe, visibilidade → controles existentes | Estado de vendas e ação principal | Indicadores e gestão por tarefa | Links dispersos; financeiro não deve parecer saldo disponível |
| `/eventos/[id]/ingressos/participantes` | Consultar participante/pedido | Estado e referência URL; CSV → exportação; entrada → portaria | Pessoa/lote/estado antes da referência | Tabela com detalhes e filtros | Falta limpar filtros e voltar preservando contexto; sem exportação de participantes |
| `/eventos/[id]/relatorio` (novo) | Encerrar avaliação e preparar próximo evento | Presença declarada ou entrada real, exportar, mensagem, duplicar | Métricas essenciais e ações de continuidade | Resumo e distribuição de estados | Destino inexistente; nunca inferir presença física a partir de RSVP |
| `/organizador/ingressos/recebimentos` | Entender recebimentos e resolver pendências | Valores confirmados/previstos, histórico e conexão do recebedor | Resumo e pendência primeiro | Resumo, histórico e conta do vendedor | Enums crus; termos de previsão/liquidação misturados |
| `/organizador/assinatura` | Entender cobertura e próximo vencimento | Cobertura atual, créditos e cancelamento programado; pagamentos/ofertas | Situação e cobertura antes das ações | Resumo e benefícios | Falta ligação clara ao histórico; alteração programada precisa ficar visível |
| `/assinatura/ofertas` | Comparar opções elegíveis | Catálogo existente → checkout | Opções de compra e preço | Comparação existente | Preservar disponibilidades e seleção pelo parâmetro `tipo` |
| `/assinatura/pagamentos` | Localizar compra e estado de cobrança | Pedido, cursor, movimentações → checkout | Estado e valor primeiro | Histórico por pedido | Acrescentar orientação de escopo, sem chamar pedido pendente de pagamento |
| `/organizador/conta` | Encontrar configurações pessoais | Dados, privacidade, assinatura, pagamentos e ajuda | Lista única com nomes claros | Perfil e destinos | Resumo financeiro repetia conteúdo da assinatura |
| `/conta/dados` | Atualizar perfil | Nome, foto e telefone → API existente | Formulário em uma coluna | Largura de leitura controlada | Preservar validação, crop e descarte de foto não salva |
| `/conta/seguranca` | Controlar sessões e privacidade | Sessões, contato público e autenticação financeira | Seções independentes | Seções sem caixas duplicadas | Preservar gates financeiros e papel do proprietário |
| `/organizador/notificacoes` | Resolver atualizações pendentes | Pedidos → confirmações; resposta/presente → evento; cobrança → assinatura | Pendências e não lidas primeiro | Filtro URL e agrupamento por assunto | Sem filtro persistente e ordem pouco orientada à ação |
| `/organizador/ajuda` | Encontrar orientação ou acompanhar chamado | Guia por tarefa → evento/assinatura/conta; chamados existentes | Orientação e chamado | Ajuda contextual e histórico | Somente central de suporte, sem orientação das tarefas principais |

## Contratos preservados

As páginas continuam autorizando organização, usuário ativo, proprietário e flags no servidor. A duplicação é um comando explícito: um novo rascunho sem convidados, pedidos, códigos, cobrança, vínculo financeiro ou publicação. CSV usa células protegidas contra fórmulas, limite declarado e autorização do mesmo evento; não contém QR, tokens ou credenciais. Publicação, mensagens e decisões financeiras continuam ações separadas. Mudanças de domínio foram commitadas separadamente da apresentação.

## Resultado implementado

A agenda da página inicial passou a usar data e horário, com rascunhos separados. A busca de eventos e convidados é aplicada à organização e ao conjunto armazenado antes da paginação. Busca, estado, modalidade e cursores permanecem na URL; o hub conserva a volta à lista filtrada e valida o destino para impedir redirecionamento externo. No celular, as seções ficam em um seletor rotulado; no desktop, em links visíveis com estado atual.

O hub apresenta uma ação seguinte e um checklist baseado na configuração salva. O relatório diferencia respostas de RSVP de entradas verificadas na portaria, permite filtrar a lista, exportar CSV, preparar comunicação e abrir uma nova edição. A duplicação mantém a modalidade e os metadados permitidos; um evento com ingressos começa sem lotes, capacidade, configuração comercial ou credenciais. O modelo visual usa o endpoint já existente e mantém a política de membro ativo com benefício mensal.

Recebimentos separa valor bruto aprovado, líquido informado e liberação pelo provedor. Taxas, valores pendentes, revisão e reembolsos têm explicação própria; nenhum cálculo do domínio foi alterado. Assinatura destaca cobertura, créditos, cancelamento e mudança programada. Conta, notificações, ajuda e os destinos do evento oferecem retorno e orientação contextual. Impressão, edição/estúdio, checkout e portaria conservam seus guardas e as responsabilidades das outras frentes.

## Contratos das operações novas

| Operação | Autorização e entrada | Resultado e proteção |
| --- | --- | --- |
| `POST /api/organizador/eventos/[id]/duplicar` | Sessão e propriedade da organização antes do corpo; ingressos exigem flag e proprietário ativo; mesma origem; 10/min; JSON estrito de até 2.048 bytes com nome, data, hora e nonce UUID | `201` novo / `200` repetição; recibo único por organização, evento e nonce; impressão digital vincula ator e parâmetros; transação engloba capacidade, imagens, rascunho, recibo e auditoria; recibo expira em 30 dias; repetição com parâmetros diferentes é `409` |
| `GET /api/organizador/eventos/[id]/participantes/exportar` | Mesmo escopo por evento; ingressos exigem flag e proprietário; 10/min; estado opcional validado por modalidade | CSV com BOM, delimitador e células protegidas contra fórmulas; sem QR/tokens; até 10.000 linhas; excesso devolve `422` antes de criar arquivo; download privado com contagem de linhas |
| Aviso para inscritos no endpoint existente | Mesmo escopo por evento e proprietário para ingressos; contas ativas, verificadas, sem opt-out; somente ingressos emitidos ou usados | Deduplicação por endereço; disputa transacional de registro de privacidade preservada; titularidade revalidada na reserva do envio e imediatamente antes do transporte; nenhum envio real na validação |

## Validação executada nesta frente

- **78/78 testes focados aprovados** em `tests/organizer-stage5.test.mjs`, `tests/event-navigation-contract.test.mjs` e `tests/identity-tenancy.test.mjs`. Cobrem fronteira HTTP real, isolamento por organização, precedência da autorização, origem, corpo, repetição, proteção do CSV, limite sem truncamento e elegibilidade/troca de titular nos avisos.
- **Typecheck e ESLint sem erros** nos arquivos alterados. Tipos de rotas gerados com `next typegen` antes do TypeScript. `git diff --check` sem problemas.
- **16 capturas locais em Chromium**, quatro composições reais (lista, próximo passo, relatório e resumo financeiro), em 320/1440 e claro/escuro. Nenhum overflow horizontal e nenhuma violação detectada pelas regras axe WCAG 2 A/AA e 2.1 A/AA. A primeira passagem identificou contraste insuficiente no fallback de capa do cartão no tema escuro; o título foi movido para a superfície de conteúdo e o selo passou a ter fundo opaco.
- Harness reproduzível: `scripts/audit-organizer-components.mjs`. Usa componentes e CSS reais com dados sintéticos e renderização estática; não prova hidratação, transporte ou jornada completa do Next. O executável pode ser indicado por `CHROMIUM_EXECUTABLE_PATH`, e a pasta de saída por `ORGANIZER_PREVIEW_OUTPUT`. Gera capturas e `visual-review.json`, com saída não zero para overflow ou falha axe.

### Validação preparada para CI

`tests/integration/event-copy.mongo.mjs` executa seis solicitações concorrentes e verifica um único rascunho/recibo/auditoria, conflito de parâmetros e ator, isolamento, rollback após falha da auditoria, modalidade de ingressos sem configuração comercial e repetição após remoção. O grafo de módulos e a sintaxe foram validados localmente; o teste com replica set não foi executado neste ambiente.

`tests/browser/organizer-stage5.spec.ts` cobre busca no conjunto armazenado e retorno com filtros, relatório RSVP versus entrada, download do CSV filtrado, diálogo de duplicação sem confirmar, e sete destinos em ambos os temas. `tests/browser/event-hub.spec.ts` valida o novo seletor, teclado, seção Relatório, evento arquivado e separação entre proprietário, portaria e organização estrangeira. As jornadas de navegador com Next/Mongo e a execução WebKit dependem da CI.

Não se declara pesquisa com participantes, homologação de pagamentos, envio real de mensagens ou execução local de Mongo/WebKit. A evidência local é complementar à CI integrada, que também deve atualizar inventário/OpenAPI das duas operações novas.
