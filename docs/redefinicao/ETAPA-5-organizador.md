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

As páginas continuam autorizando organização, usuário ativo, proprietário e flags no servidor. A duplicação será um comando explícito: um novo rascunho sem convidados, pedidos, códigos, cobrança, vínculo financeiro ou publicação. CSV usa células protegidas contra fórmulas, limite declarado e autorização do mesmo evento; não contém QR, tokens ou credenciais. Publicação, mensagens e decisões financeiras continuam ações separadas. Mudanças de domínio serão commitadas separadamente da apresentação.

## Evidências

Em implementação. Testes automatizados, capturas e limitações serão acrescentados ao concluir esta frente. Não se declara pesquisa com participantes, homologação de pagamentos ou execução de Mongo/WebKit neste ambiente.
