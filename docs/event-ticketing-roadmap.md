# ConvitePlus Ingressos

## Fase 1 — MVP gratuito
- Preservar convites existentes: modalidade ausente equivale a convite tradicional. Não modificar cobrança atual.
- Estúdio: modalidade, capacidade inteira positiva, janela de inscrição, prévia e publicação com regras existentes de plano/crédito.
- Inscrição autenticada, emissão individual, cancelamento e capacidade controlada atomicamente no MongoDB. Idempotência por solicitação; impedir excesso de capacidade sob concorrência.
- QR com token aleatório criptograficamente seguro, sem dados pessoais; armazenar hash e restringir leitura ao titular. Check-in atômico, vinculado ao evento, autorizado para organizador ou colaborador com permissão específica. Registrar auditoria e impedir reutilização.
- Dashboard convidado: ingressos e status; organizador: inscritos, capacidade, check-in e scanner com alternativa manual. E-mail com identidade ConvitePlus, sem depender do envio para concluir inscrição.
- Manter funcionalidade desativada por padrão até validação; nenhuma migração destrutiva.

## Critérios de aceite
- Build, TypeScript, testes de regressão de cobrança e convites tradicionais.
- Testes de concorrência para última vaga e dupla leitura, autorização entre eventos e contas, cancelamento, expiração, idempotência e falhas de e-mail.
- Testes mobile iOS Safari e Android, desktop, acessibilidade e câmera indisponível.
- Preview validado antes de merge; não publicar automaticamente.

## Fases futuras
2. Ingressos pagos: validar Mercado Pago marketplace/split, OAuth, taxas, estornos, chargebacks e obrigações fiscais; pedidos e ledger separados dos planos/créditos. Não ativar cobranças até aprovação.
3. Lotes, cupons, relatórios e colaboradores.
4. Descoberta pública opt-in; eventos privados nunca indexados por padrão.

Este documento é planejamento inicial, não comprovação de implementação ou testes.

## Entrega incremental — gestão operacional
- Página administrativa /admin/ingressos e menu: indicadores reais de configurações, capacidade, emissão, check-in e cancelamento, sem exposição de credenciais.
- Página de preparação do organizador com autenticação, verificação de proprietário e flag de ambiente; configuração rejeita prazos passados ou além do prazo RSVP.
- Testes unitários de credenciais e bloqueio por flag: node --test tests/ticketing.test.mjs.
- A emissão continua bloqueada na configuração. A ativação depende de isolar todas as entradas RSVP, validar publicação e concorrência, integrar experiência pública e testar em ambiente isolado.
- Pagamentos de ingressos, lotes, cortesias, OAuth marketplace, conciliação, reembolsos e repasses ainda não implementados nesta entrega. Não utilizar credenciais de cobrança dos planos como credenciais dos vendedores.

## Entrega incremental — carteira autenticada
- /convidado/ingressos com acesso restrito à conta verificada, listagem sem hashes e menu condicionado à flag experimental.
- Recuperação de código manual com rotação e verificação da publicação; cancelamento explícito. Uma inscrição cancelada pode ser reemitida se houver vaga e as condições da inscrição continuarem válidas.
- QR visual, scanner e inscrição pública seguem pendentes. O código de entrada manual não substitui a validação do fluxo público.

## Entrega incremental — lotes e cortesias
- Rascunhos de lotes gratuitos ou pagos, com quantidade, centavos inteiros e janela de disponibilidade. Interface de preparação, não checkout.
- Criação e remoção por proprietário, vinculadas à organização e ao evento; guarda transacional compartilhada com a capacidade do evento. O total de lotes não pode ultrapassar a configuração nem o benefício de publicação. Redução de capacidade ou prazo incompatível é rejeitada.
- Venda real depende de estoque/reservas por pedido, expiração, emissão pós-pagamento, OAuth de cada vendedor e conciliação. Checkout Pro marketplace 1:1 usa access token do vendedor e marketplace_fee: https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/integration-configuration/integrate-marketplace
- Não foi definida comissão comercial. Não há operação financeira nem repasse ativo. A configuração é experimental, e não substitui testes de integração.

## QR Code e leitura
- QR local sem serviço externo ou exposição do token. Matriz fixa 3-L, teste de referência independente. Leitura por BarcodeDetector (câmera e imagem) quando suportado; código manual é fallback, inclusive em Safari sem suporte. A leitura só preenche o formulário; confirmação usa check-in existente. Teste físico de iOS/Android pendente.

## Fluxo gratuito controlado
- Flag TICKETING_FREE_ENABLED desativada por padrão. Ativação explícita por proprietário, após publicação válida, sem RSVP ou pedidos anteriores; modalidade persistida no evento e guarda de RSVP centralizada. Página opt-in /ingressos/[id] com noindex; emissão autenticada, estoque por lote e evento na mesma transação, cancelamento devolve vaga. Uma inscrição por conta/evento. Lotes pagos não ativados.
- Estúdio salva rascunho e segue à configuração de lotes. Não habilitar flags em produção sem testes de concorrência e regressão de entradas legadas.

## Marketplace de teste
- OAuth vendedor separado com state descartável, PKCE S256 e credenciais cifradas, vinculadas à organização. Apenas tokens de teste aceitos. Conectar novamente a mesma conta quando a autorização expirar; renovação automática pendente.
- Configurar aplicação Marketplace separada e redirect URI /api/organizador/ticket-marketplace/callback. Variáveis: TICKETING_EXPERIMENTAL, TICKETING_MARKETPLACE_TEST_ENABLED, TICKETING_ISOLATED_TEST_DATABASE (true apenas em banco separado), TICKETING_MP_CLIENT_ID, TICKETING_MP_CLIENT_SECRET, TICKETING_MP_WEBHOOK_SECRET, TICKETING_MP_ORIGIN (HTTPS), TICKETING_MP_FEE_BPS (comissão explícita em pontos-base). A flag é recusada em Vercel production. Não reutilizar token de planos.
- Adapter Checkout Pro sandbox com marketplace_fee, external_reference, vencimento e callback exclusivo. A conexão e preferência ainda dependem de validação real em sandbox e do serviço de pedidos.

## Pedidos pagos em sandbox
- Pedido próprio e reserva de vaga por lote e evento, com ticket reservado sem credencial recuperável. Preferência de teste com split e vencimento, retorno do navegador não emite ingresso. Webhook valida assinatura, consulta pagamento pelo token do vendedor, confere valor, BRL, identificador, conta e live_mode=false antes de emitir. Estorno e disputa invalidam credencial não usada.
- Uma compra por conta/evento no MVP. Retentativas e reservas expiradas ou ambíguas ficam retidas para conciliação; não liberar automaticamente até confirmar impossibilidade de pagamento tardio. Reembolso iniciado pelo comprador, rotina automática de conciliação/expiração, renovação OAuth, confirmação de taxas e liquidação, operação real e testes com contas separadas continuam pendentes. Nenhuma cobrança de produção autorizada.

## Cortesias com prazo de entrada
- Prazo de inscrição e limite opcional de entrada são distintos, informados no horário de Brasília. Check-in posterior ao limite é recusado atomicamente sem consumir o ingresso. O limite é exibido antes da inscrição. Cortesias são abertas a qualquer conta elegível; não existe classificação de gênero automática.

## Segurança da portaria (validação online)
- Formato CP1 exclusivo, 232 bits aleatórios, somente hash no banco. QR temporário de cinco minutos, rotação na carteira; códigos legados devem ser regenerados, não há migração de dados nem perda de ingressos. Não interpretar links ou QR Pix; leitura de imagens removida, entrada manual aceita apenas o mesmo formato.
- Autorização de proprietário ativo, organização/evento selecionados, modalidade e publicação válidas, configuração habilitada, titular verificado, lote vinculado e limite de entrada. Pagos exigem pedido aprovado vinculado ao ingresso, apenas sandbox isolado. Não há consulta global por token.
- Check-in atômico com auditoria e guarda compartilhada; duplicidade, cancelamento, expiração, disputa e falta de confirmação são recusados. Limite persistente de 180 tentativas por minuto por conta/organização; indisponibilidade não aprova. Nenhuma autorização offline. O código temporário reduz risco de captura, mas não prova identidade física do portador.
- Referência funcional pública Sympla: https://ajuda.sympla.com.br/hc/pt-br/articles/115002738546-Como-utilizar-o-aplicativo-Sympla-Organizador-Android. Não há acesso à arquitetura interna da Sympla. Testar concorrência em MongoDB, captura em iOS/Android e fluxos de pagamento antes de liberar.

## Segurança financeira: reconciliação e compras
- Compra confirma preço em centavos; servidor recalcula a partir do lote, rejeita divergência e vincula retentativa a mesmo lote/valor/conta. Rate limit persistente e trava local de clique. TICKETING_SALES_PAUSED=true bloqueia novas compras sem desligar webhooks e conciliação.
- Notificação assinada nunca aprova por si só. Consulta autenticada confere identificador, conta, referência, moeda, modo, valores e atualização do provedor. Registro separado por pagamento, sem dados de cartão ou tokens. Pagamentos adicionais, divergências, aprovação tardia, estorno parcial ou inconsistência são sinalizados para revisão; ingresso em revisão não é aceito na portaria nem recuperado.
- Não liberar estoque ou prometer devolução sem confirmação externa; integração de estornos e liquidação real ainda exige homologação. A configuração sandbox continua obrigatória.

## Transparência nos três painéis
- Histórico de pedidos com referência, valor, status e última consulta; convidado limitado ao titular verificado, organizador ao proprietário da organização e administrador autenticado ao painel global. Consulta manual busca IDs no Mercado Pago por referência do pedido e reusa verificação central; não altera preço, não autoriza cobrança e não aprova manualmente. Limites de frequência e auditoria das consultas administrativas. Busca limitada a três pagamentos por execução; volumes maiores exigem investigação do suporte.
- Histórico de divergências para admin e proprietário, sem dados bancários ou tokens. Exclusão definitiva administrativa de eventos com ingressos bloqueada. Estornos devem ser confirmados pelo provedor; automatização de reembolso, fechamento contábil, liberação de reservas abandonadas, testes de integração, MFA administrativo e homologação continuam requisitos antes de produção.

- Credenciais marketplace exigem SETTINGS_ENCRYPTION_KEY independente, com mínimo de 32 bytes; a pausa de vendas não impede conciliação. O limite por pedido só é consumido após autorização do titular/organização/admin. Retomada do checkout valida publicação e configuração atuais. A preferência já emitida pelo provedor não é revogada automaticamente: aprovações tardias ficam para revisão.

## Estúdio de ingressos — modalidade desde o início
- Seleção explícita de convite tradicional ou evento com ingressos. Rascunho da modalidade isolado do convite e persistido com RSVP, acompanhantes e presentes desativados. Identidade visual reaproveita o estúdio. Nova preparação em etapas complementares: capacidade, lotes, produtor/regras, recebimentos, revisão e publicação. Link não listado; uma inscrição por conta. Revisão deve ser persistida antes da publicação/ativação e é invalidada por alteração prévia de capacidade ou lotes. Benefício de publicação deve cobrir capacidade configurada, não apenas ingressos vendidos. Pagos continuam sandbox.

- Fase 2 implementada em seis passos: capacidade, lotes, organizador/regras, recebimentos, prévia/revisão, publicação. Revisão autenticada com auditoria e validação de estoque/horários, controle de alteração da configuração e bloqueio de recebimento pago sem vendedor sandbox. Prévia compartilha o resumo visual com a página pública; a capa local ainda pode depender de upload na publicação. Campos de produtor e regras são persistidos ao confirmar revisão; não constituem política jurídica homologada. Abertura de inscrições é separada e explícita.

- Identidade visual escolhida no estúdio reaproveitada no cabeçalho público e na prévia. Confirmação tradicional e efeitos de RSVP não fazem parte da configuração de ingressos. Alterações relevantes exigem nova revisão; proteção adicional contra exclusão em massa e exibição indevida por link RSVP. Casos de validação de capacidade, prazos, preços e aceite adicionados à suíte.

## Recebimentos e reembolso sandbox
- Renovação OAuth sob demanda antes do vencimento, lock persistente e verificação de identidade e ambiente. Se a renovação for incerta, reconectar a mesma conta. Não enviar credenciais por e-mail ou navegador. Nenhum token real é aceito.
- Valores líquidos, taxa identificada e status/data de liberação somente quando retornados pelo pagamento autenticado. Totais segregados de planos/créditos e identificados como teste; não são extrato contábil nem saldo bancário. Campos ausentes ficam desconhecidos. Validar semântica dos campos com pagamentos split reais em sandbox e relatório de liberações antes de produção.
- TICKETING_REFUNDS_TEST_ENABLED=true habilita solicitação pelo titular e autorização integral pelo proprietário. Não permite reembolso de ingresso utilizado, alteração de valor ou dupla submissão. Confirmação é por nova consulta ao provedor. Falhas e saldo insuficiente ficam em revisão, sem nova tentativa automática. Reserva não é devolvida automaticamente. Não há promessa de reembolso sem saldo; eventual devolução parcial/adicional e casos de disputa precisam de suporte e política jurídica.
- Endpoint GET /api/cron/ticket-marketplace com Authorization: Bearer TICKETING_CRON_SECRET (>=32 bytes), separado do billing. Processa um pedido por chamada, lease e nova tentativa. Precisa de agendador externo no ambiente de teste; não agendado na produção Vercel. Reservas expiradas não são liberadas só porque a busca está vazia. Aprovações tardias exigem revisão.
- Aplicação Marketplace separada, credenciais e comissão TICKETING_MP_FEE_BPS precisam ser configuradas pelo responsável, com contas de teste distintas e banco isolado. Produção bloqueada. Referências: https://www.mercadopago.com.br/developers/pt/docs/split-payments/split-1-1/integration-configuration/integrate-marketplace e https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-api-payments/create-refund/post.

## Gate de lançamento
- Reserva vencida: só libera em sandbox com TICKETING_RELEASE_TEST_ENABLED=true, preferência expirada há pelo menos 24h e duas buscas vazias separadas por 15 min; conserva pedido e QR cancelado, pagamentos tardios vão para análise. Nova compra pelo mesmo titular ainda requer migração de índices e fluxo próprio. Casos de pagamento pendente ou cancelado não são liberados por esse mecanismo.
- Cancelamento: configuração definitiva, bloqueia ingresso e lotes, registra motivo, prepara devoluções elegíveis para processamento individual autorizado. Pendências, saldo insuficiente e ingressos usados exigem tratamento específico. Não equivale a reembolso coletivo automático homologado.
- CSV financeiro autenticado e limitado a 10 mil pedidos por exportação, sem e-mail, credenciais ou QR; valores inteiros em centavos e proteção contra fórmulas. 

- Portaria delegada por evento a colaboradores ativos já existentes, sem conceder novas permissões financeiras; revogação, escopo e auditoria. Scanner jsQR 1.4.0 empacotado localmente (Apache-2.0), sem upload de imagem ou CDN, com fallback manual. Requer teste físico iOS/Android e instalação npm verificada.

- Compra de até 10 ingressos pagos do mesmo lote em uma transação, preço unitário e total exatos, um QR por assento, reembolso integral somente se todos estiverem sem uso. Multi e nova compra após expiração dependem de migração de índices sandbox: pare vendas e todos os processos do módulo, faça backup, use banco explicitamente isolado e execute node scripts/migrate-ticket-indexes.mjs --confirm-sandbox-maintenance; somente então TICKETING_MULTI_TEST_ENABLED=true. Índices são verificados em runtime. Não executar em produção. Não foi executada migração neste trabalho.

## Escopo aprovado e requisitos de homologação
- Virada automática por dependência entre lotes (esgotamento ou encerramento), respeitando janela própria e capacidade total. Vagas devolvidas ao anterior podem voltar a ter prioridade enquanto ele estiver aberto.
- Cupons sandbox (1% a 90%, limite por pedido, cálculo inteiro no servidor, reserva/estorno de uso), transferência mediante token de 15 minutos vinculado à conta verificada do destinatário, QR antigo revogado; comprador continua responsável financeiro.
- Catálogo /ingressos opt-in, lista de espera sem reserva garantida e contagem de interessados. Dashboard por evento com estoque, entradas, vendas, gráfico e funil aproximado baseado em consentimento, sem rastreamento externo. CSV com escopo e auditoria.
- E-mails transacionais de teste via outbox separado, layout oficial, confirmação de estados e varreduras de cancelamento/lista de espera. TICKETING_EMAIL_TEST_ENABLED=true e TICKETING_EMAIL_TEST_RECIPIENTS (até cinco endereços de teste explicitamente autorizados). GET /api/cron/ticket-notices usa TICKETING_CRON_SECRET. Não enviar a clientes reais. Agendador externo sandbox necessário para os dois endpoints cron.
- Antes de produção: validar build, testes MongoDB com concorrência, migração em banco isolado, scanner físico, homologação OAuth/split/refund/repasse/expiração, SMTP e processamento de filas. Confirmar regras de cancelamento e estornos parciais e adicionais. Nenhuma cobrança real habilitada. Configurar taxas, aplicação Marketplace, credenciais no provedor e não em chat/commit. Não há garantia absoluta de segurança.

- A primeira validação independente instalou dependências, mas detectou TS2322 na carteira (valor `unknown` usado como filho JSX). Corrigido com coerção booleana; confirmar o próximo check. Não considerar build aprovado enquanto o check não concluir.

## Integração pública e identidade de ingresso
- Link /convite/[id] redireciona eventos de ingresso publicados e habilitados (ou cancelados) para /ingressos/[id], sob as flags existentes. Convites tradicionais continuam no fluxo atual; API pública legada não retorna dados de evento de ingresso.
- Três modelos de ingresso digital (Clássico, Noite, Festival) persistidos na revisão e compartilhados entre prévia, lotes públicos e carteira. Sem impacto no token, no estoque ou no preço. Eventos antigos usam Clássico. Carteira não apresenta acesso válido para eventos cancelados ou indisponíveis.
- Fixtures de regressão atualizadas para manter todos os 26 modelos existentes, a validade sem prazo dos créditos avulsos e as dependências atuais de arquivamento e notificações. Validação do novo commit ainda necessária.

## Liberação de reservas — evidência terminal
- A liberação sandbox agora aceita uma busca completa sem pagamentos ou somente pagamentos rejeitados/cancelados, com observações autenticadas e valores íntegros. Duas verificações do mesmo conjunto separadas por 15 minutos, preferência expirada há 24 horas, nenhuma confirmação financeira, transação de estoque e cupom. Pagamentos pendentes, inconsistentes ou sem preferência verificável permanecem retidos para conciliação. Não é homologação do Mercado Pago real.

## Reembolso coletivo sandbox
- Autorização explícita na confirmação de cancelamento (flag TICKETING_AUTO_REFUNDS_TEST_ENABLED), armazenada com ator e auditoria. Worker autenticado /api/cron/ticket-refunds processa um pedido por chamada com lease, revalida proprietário ativo e os requisitos existentes de reembolso integral. Pedidos conflitantes são adiados sem impedir a fila; operações de resultado incerto nunca são reenviadas automaticamente. Somente devolução integral autenticada e todos os ingressos não utilizados permitem restituir estoque e cupom atomicamente. Disputas, reembolsos parciais, pagamentos tardios e divergências permanecem em conciliação. Exige agendamento sandbox e homologação externa.

## Homologação e execução das filas
- CI passa a usar MongoDB 7 replica set descartável em localhost, com modelos e transações reais: disputa pela última vaga, emissão duplicada, scanner simultâneo, cancelamento, reserva terminal, pagamento tardio, estorno parcial e integral concorrente. Provedor e benefício de publicação são simulados no teste; não é transação financeira real. O build completo também integra o workflow.
- Agendador externo: node scripts/run-ticket-workers.mjs com TICKETING_WORKER_ORIGIN (HTTPS sandbox) e TICKETING_CRON_SECRET (mesmo segredo do servidor). Executa conciliação, e-mails e fila de estornos. Workflow ticketing-workers.yml preparado para a branch padrão (agendamento do GitHub somente na branch padrão), com secrets TICKETING_SANDBOX_ORIGIN e TICKETING_SANDBOX_CRON_SECRET; sem secrets não chama nenhum endpoint. Não foi configurado acesso externo nem habilitada produção.

- Admin: painel de saúde das três filas, última execução autenticada, pedidos em revisão, reservas vencidas retidas, solicitações de estorno e e-mails pendentes/incertos. Não exibe segredos. Ingressos utilizados em cancelamentos coletivos são encaminhados à revisão, sem travar a fila; motivos financeiros preexistentes são preservados.

## Configuração administrativa
- Administração > Configurações > Ingressos: controles e credenciais Marketplace por ambiente, persistidos no MongoDB, com auditoria e segredos criptografados. Valores existentes de ambiente são fallback. Chaves e webhook não são devolvidos ao navegador; a comissão é em pontos-base.
- Permanecem na infraestrutura: SETTINGS_ENCRYPTION_KEY, TICKETING_ISOLATED_TEST_DATABASE (somente quando o banco é realmente isolado), MONGODB_URI e TICKETING_CRON_SECRET. A rotina externa ainda precisa de configuração. Nenhuma venda real é desbloqueada pelo painel; as credenciais de planos e créditos permanecem separadas.
