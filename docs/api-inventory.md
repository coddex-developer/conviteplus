# Contratos HTTP das APIs

## Cobertura e verificação

Cada arquivo de rota e método HTTP explicitamente exportado tem uma política resolvida pelo inventário: `defineRoute` para rotas JSON privadas e `withApiContract` para os demais contratos. A contagem vem da descoberta dos arquivos atuais e é publicada nos artefatos da verificação; adicionar uma rota não exige substituir totais fixos nos gates. O inventário verifica o método e o caminho de cada exportação, inclusive aliases e chamadas genéricas TypeScript. Uma chamada de wrapper em outro método do mesmo arquivo não satisfaz a verificação.

`node scripts/audit-api-routes.mjs` falha se houver arquivo/método sem contrato ou se o OpenAPI estiver desatualizado. O CI publica `inventory.json`, `inventory.md` e `openapi.json` no artefato `conviteplus-api-inventory`. A descrição versionada está em [openapi.json](openapi.json). Ela documenta políticas de transporte, autenticação, tamanhos, frequência, parâmetros e representações especiais; refinamentos de negócio e decisões de autorização permanecem nos validadores/serviços identificados na especificação.

A descrição versionada usa referências padrão OpenAPI 3.1: o documento principal aponta para um Path Item por rota em `openapi/paths/`. Os schemas compartilhados continuam no documento principal, com referências relativas corrigidas nas partes. O gate reconstrói o documento inteiro e exige igualdade profunda com a especificação gerada do código, recusando arquivos ausentes, extras e referências inesperadas. O artefato da CI conserva o `openapi.json` completo e independente para download e importação em ferramentas que esperam um único arquivo. `--write` regenera todas as partes e remove somente arquivos antigos reconhecidos como gerados.

O número de métodos declarados não inclui os métodos `HEAD` e `OPTIONS` implementados automaticamente pelo Next. Eles também aparecem na especificação. O `HEAD` implícito executa a autorização e a consulta de GET e devolve os mesmos status/cabeçalhos, sem corpo. O `OPTIONS` automático e o 405 de método inexistente continuam sob responsabilidade do Next.

Os números do inventário medem cobertura de contrato. Não representam uma contagem de testes de negócio independentes nem garantem ausência de defeitos. Testes de transporte, domínio, concorrência e HTTP real verificam riscos diferentes. Todas as operações com corpo JSON precisam de schema estrutural, incluindo `POST /api/organizador/conta`, que reúne as ações de MFA financeiro em um schema discriminado estrito.

A [central de notificações](notification-center.md) acrescenta feed, preferências e inscrições push, com alternativas explícitas de sessão de administrador, organizador e convidado no OpenAPI. Seus métodos e schemas são verificados individualmente, incluindo a preparação explícita da chave de push e o cancelamento de inscrição. `GET /api/cron/notification-delivery` usa credencial de cron e não autenticação por cookie. O gerador segue constantes e regex importadas sem avaliar módulos da aplicação; refinamentos que dependem de execução ficam identificados no schema.

## Contrato de transporte

`shared/http/contract.ts` injeta o armazenamento durável de frequência no núcleo executável `contract.mjs`. A política é explícita por método: tipo de acesso, autorização, origem, formato/tamanho de corpo, frequência e preservação de resposta. Políticas privadas exigem autorização real e origem nas mutações; delegações a um protocolo exigem justificativa no código e no inventário.

A ordem normal é método, disponibilidade de funcionalidade quando aplicável, autorização, origem, frequência, leitura limitada, validação de domínio, serviço e resposta. Os serviços mantêm o escopo por organização, convidado, titular de ingresso ou recurso. A camada de transporte não inventa um principal para endpoints públicos nem substitui assinaturas de provedores por cookies.

- O identificador de requisição nasce no servidor. Chamadas internas, como QStash → worker, conservam o mesmo identificador. Cabeçalhos de entrada não o controlam.
- Respostas privadas têm `Cache-Control: private, no-store`, `X-Request-Id` e `X-Content-Type-Options: nosniff`.
- Status existentes, campos de sucesso, cookies separados, redirects, respostas vazias, binários e streams são preservados. Downloads e streams não são serializados como JSON.
- Erros JSON têm `code`, `message` e `requestId`. Códigos públicos de domínio, inclusive `account_suspended`, são preservados. Erros 4xx mantêm extensões usadas pelos clientes, como a compra pendente; mensagens e detalhes internos de 5xx são removidos.
- Erros Zod com caminhos de campos podem acrescentar `fieldErrors`, sem ecoar valores enviados. Logs de falha contêm somente identificador e rótulo estático.
- `429` inclui `Retry-After`. Uma falha de armazenamento não libera a operação protegida.

### Corpo e origem

O limite é aplicado aos bytes realmente lidos do stream, além de conferir `Content-Length`. JSON exige tipo de mídia JSON, UTF-8 válido e sintaxe válida. Schemas e validadores de domínio continuam validando os campos e relações. Payload extra é rejeitado pelos schemas estritos revisados. POST/DELETE sem corpo aceitam streams vazios do Next, mas rejeitam conteúdo.

Limites são específicos: credenciais e comandos pequenos, documentos de convite maiores, imagens base64 de até aproximadamente 900 mil caracteres, multipart de 4 MiB mais margem para cabeçalhos. A lista exata por operação está no inventário; um limite uniforme de 192 KiB quebraria contratos de edição de convite e foto.

Mutações por cookie exigem origem exata e rejeitam `Sec-Fetch-Site` cruzado. A equivalência localhost/127.0.0.1 é permitida apenas em HTTP, na mesma porta, com banco isolado explicitamente habilitado e fora da Vercel. `Forwarded` e `X-Forwarded-Host` não autorizam origem.

### Frequência e TTL

O adaptador usa o modelo existente `RateLimitDB`/`TicketScanRateDB`; não renomeia a coleção nem redefine limites financeiros. A chave separa ação, identidade, janela e horário do servidor. O TTL apenas remove documentos antigos: uma janela expirada não concede acesso adicional.

Rotas privadas usam identidade validada. Em rotas públicas com limite genérico, apenas o endereço fornecido pela plataforma Vercel é aceito; a identidade do bucket é protegida com HMAC. Fora desse ambiente, o fallback é um bucket compartilhado, sem confiar em cabeçalhos arbitrários. Instalações próprias precisam dimensionar esse limite ou configurar um adaptador de proxy confiável antes de ampliar tráfego. Métricas de ingressos mantêm o limite por evento, sem introduzir identificação por IP, cookies ou fingerprint.

## Protocolos preservados

| Superfície | Controle que permanece responsável |
|---|---|
| OTP de e-mail | Origem, schema estrito, limites por IP/e-mail, expiração e consumo único do serviço de autenticação |
| Google OAuth e callbacks | Estado/credencial, redirect permitido e cookies do fluxo original |
| Links de convite e RSVP | Token/capacidade do convite, acesso ao evento, prazo e identidade quando exigida |
| Webhooks Mercado Pago | Assinatura, vínculo de recurso, ambiente e reconciliação idempotente; bytes originais preservados |
| QStash | Verificação JWT sobre os bytes originais, worker permitido e limites; assinatura inválida retorna 403 |
| Cron | Credencial de serviço e controles do worker; não exige Origin de navegador |
| Cloudinary e multipart | Autorização do titular, validação de imagem e limite durante a leitura; assinatura de upload continua POST sem corpo |
| Wallet, CSV, ICS, logo e HTML de descadastro | Formato, headers, redirects e autorização/capacidade específicos; sem conversão para JSON |
| Atendimento em tempo real | Upgrade, origem e viewer válidos; stream de alterações limitado ao escopo do usuário |

Os limites financeiros e de portaria já existentes permanecem nos respectivos serviços. Webhooks e callbacks não recebem uma limitação genérica por IP que possa impedir reconciliação ou retries legítimos. As exceções são explícitas e têm justificativa, não um bypass silencioso.

## Correções de integridade e idempotência

- Criação administrativa de convidado e auditoria ocorrem na mesma transação.
- Alterações de automação e retorno de falha definitiva à fila são auditados atomicamente. O processamento da fila começa depois do commit.
- Alterações de configurações sensíveis auditam a ação, sem registrar valores de credenciais.
- Aprovação de participação grava RSVP e decisão na mesma transação. Repetição de decisão já consumida retorna conflito.
- A leitura administrativa do detalhe de notificação é livre de escrita; o cliente marca a leitura pelo PATCH existente.
- Assinaturas administrativas usam bloqueio transacional de organização, chave de operação única e impressão digital do conteúdo. Repetição idêntica reaproveita o resultado; conteúdo divergente retorna `409 IDEMPOTENCY_CONFLICT`. Um recibo antigo sem impressão digital é tratado como conflito, para evitar uma nova concessão ambígua.
- Comandos de assinatura do organizador gravam alteração e recibo na mesma transação. Um incremento no documento serializa comandos concorrentes; retries da transação reencontram o recibo. O mesmo nonce com conteúdo diferente é rejeitado. Chamadas ao provedor ficam fora da transação repetível e conservam a chave de idempotência.
- Cancelamento mantém a cobertura já paga; troca de plano altera os termos pendentes. Preços, regras de publicação e critérios de acesso não são redefinidos pela camada HTTP.
- Verificação legada de e-mail exige expiração válida e consome a prova atomicamente, vinculada ao hash, conta e e-mail atuais.

Nenhum teste usa cobrança real, contas de produção, envio real de e-mail ou dados de usuários.

## Paginação e consultas

Listagens administrativas mantêm os formatos existentes, limites e ordenação estável com `_id` como desempate. Páginas numéricas são limitadas para evitar offsets sem limite. Históricos combinados legados ainda usam a paginação numérica do cliente existente; a refatoração não muda silenciosamente esse formato.

O dashboard do convidado usa cursor de timestamp + `_id`, com até 50 respostas e 50 pedidos por página e cursores independentes para os dois fluxos. `nextCursor` é nulo no fim. O cliente percorre as páginas, deduplica IDs e cancela carregamentos substituídos, preservando a lista completa para pesquisa e contadores. Cursor inválido retorna erro de consulta; o cursor nunca substitui o filtro da conta autenticada.

`POST /api/rsvp/lookup` mantém o array de resposta e limita a consulta a 100 itens. `X-Next-Cursor` indica a próxima página, solicitada pelo parâmetro `cursor`. Suporte e listagem de eventos do organizador mantêm seus cursores existentes. A nova central de notificações aplica categoria, leitura, pesquisa e paginação no conjunto autorizado em MongoDB, sem limitar silenciosamente a pesquisa à primeira página; cada resposta contém até 50 itens e os contadores globais do destinatário.

Os novos índices compostos de paginação estão declarados nos modelos sem ativar `autoIndex` de produção. O script `scripts/migrate-api-pagination-indexes.mjs` produz uma prévia por padrão, exige o nome explícito do banco e só adiciona índices com `--apply`. Não remove índices nem altera documentos. A instalação em um ambiente real é uma operação posterior de implantação, não foi executada nesta refatoração.

## Validação reproduzível

```sh
npm ci
node scripts/audit-api-routes.mjs
npm run typecheck
npm test
TICKETING_CI_MONGO_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true' node --test tests/integration/*.mongo.mjs
npm run build
```

A integração exige um replica set descartável de MongoDB na interface local. As suítes recusam URI remota, credenciais e nomes de bancos existentes; criam bancos de teste próprios e os removem. Elas verificam concorrência, idempotência, isolamento e rollback real, inclusive falha de auditoria.

O workflow `ticketing-validation.yml` prepara esse banco, executa os testes, gera o bundle e roda Playwright em Chromium desktop e WebKit móvel. Os testes HTTP usam sessões e contas sintéticas. A cobertura inclui autorização anônima, origem, schemas, limites, contratos especiais, isolamento entre convidados, integridade da auditoria, feature flags e a matriz completa de métodos. A suíte unitária usa o contrato real e substitui somente dependências externas, como o armazenamento em memória de rate limit.

O CI também executa CodeQL e auditoria de dependências. Uma falha em qualquer gate precisa ser resolvida antes de apresentar a PR como pronta para revisão.

## Implantação e rollback

Campos novos de auditoria e metadados de recibo são aditivos; os índices de paginação são provisionados separadamente. Rollback de código é a reversão dos commits correspondentes, mantendo recibos e registros de auditoria já existentes. Não apagar provas de operações financeiras como parte de rollback. A configuração de entrega da central e seu procedimento de verificação estão no [guia de entrega de notificações](notification-delivery.md).
