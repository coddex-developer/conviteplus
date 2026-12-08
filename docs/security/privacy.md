# Privacidade: inventário, acesso aos dados e encerramento de contas

## Entrega técnica

Convidados e organizadores têm controles de **exportar meus dados** e **solicitar exclusão** na página de segurança da própria conta. As duas ações exigem autenticação realizada nos últimos 15 minutos; a interface permite encerrar a sessão atual e entrar novamente. Uma sessão restaurada por token de retorno do checkout mantém acesso ao painel, mas não conta como autenticação recente para exportação ou exclusão. A exclusão exige a confirmação literal `EXCLUIR`, origem válida e limite de requisições. A conta de outro papel não é afetada: convidado e organizador com o mesmo e-mail mantêm identidades e sessões distintas.

A exportação consulta o identificador obtido da sessão, nunca um identificador de conta enviado pelo cliente. Os documentos têm projeções explícitas. São excluídos tokens de sessão, OTP, links portadores de autorização, hashes de tokens, segredos de provedor, códigos de recuperação e dados de outros participantes. A lista de presentes filtra as reservas para o próprio titular; mensagens de suporte exigem que o chamado pertença ao titular e ao papel autenticado.

A exclusão elegível é transacional. Revoga sessões e provas vinculadas, remove dados de perfil/RSVP/participação/reservas/espera/atendimento e elimina ou suprime mensagens ainda pendentes do titular. Um comprovante mínimo da solicitação fica registrado. Alterações financeiras não são usadas como atalho para permitir exclusão: ingressos, pagamentos, reembolsos, transferências, publicações, outros membros dependentes ou contratos em andamento podem exigir resolução prévia. Nesses casos a API responde `202`, cria ou atualiza uma solicitação `pending`, apresenta motivos objetivos e preserva acesso e obrigações. Depois da resolução, a pessoa confirma novamente o pedido. A interface nunca apresenta esse resultado como conta já excluída.

No encerramento de um organizador, vínculos com outras organizações são removidos somente para esse usuário. Uma organização sem outro proprietário só é desativada quando não há as obrigações verificadas no guard. Seus contratos financeiros e referências históricas não são apagados. As credenciais de acesso ao vendedor e estados OAuth pendentes da organização encerrada são revogados localmente. O autenticador financeiro, seus desafios e os estados OAuth iniciados pelo titular são removidos na mesma transação, mesmo se outra organização continuar ativa. A exclusão não chama APIs financeiras, não cancela pagamentos e não altera regras de publicação.

## Inventário de dados e tratamento

| Grupo / modelos principais | Finalidade e acesso | Exportação / exclusão / retenção |
|---|---|---|
| GuestAccount, User, OrganizationMember | Identidade, contato, papel e vínculo organizacional; APIs autenticadas | Campos próprios exportáveis; perfil e vínculos pessoais removidos no encerramento elegível. Contato público revogado |
| Session, GuestOtp, GoogleOAuthFlow, AdminMfaChallenge | Provas temporárias de autenticação | Segredos nunca exportados. Sessões/provas do titular revogadas; TTL e verificação explícita de validade preservados. OTP de papel diferente e e-mail não verificado não são removidos por associação presumida |
| AdminMfa, AdminLoginThrottle | Segundo fator e defesa contra abuso | Segredo cifrado com chave independente; recuperação em hashes; tentativas/TTL. Administração não usa o encerramento de conta de organizador |
| OrganizerMfa, OrganizerMfaChallenge | Autenticador para decisões financeiras do organizador | Exporta somente estado e datas do fator próprio. Segredos cifrados, códigos de recuperação, hashes e versões internas não são exportados. Fator e desafios são removidos no encerramento elegível; desafio expira em cinco minutos, prova de sessão em quinze |
| RSVP, ParticipationRequest, IndividualInvitation | Respostas, pedidos e convites individuais | Respostas e convites próprios exportáveis sem tokens. Dados e convites vinculados ao titular removidos. Convites legados por e-mail exigem e-mail verificado para associação |
| GiftItem | Reservas e recebimentos de presentes | Só entradas do titular entram na exportação; essas entradas são removidas na exclusão sem mudar o total histórico recebido ou reservas de outras pessoas |
| RSVPChangeNotification | Avisos de alteração ao organizador | Avisos novos associados ao accountId; remoção por vínculo e associação legada limitada. Não expõe dados de outras contas |
| EventTicket, EventTicketOrder, TicketTransfer, TicketTransferAudit | Ingressos, acesso, cobrança, transferência e evidência operacional | Exportação somente de registros relacionados ao titular, sem QR/token nem identificador da contraparte. Obrigações ativas impedem remoção automática. Histórico financeiro/auditoria não recebe TTL arbitrário |
| CheckoutOrder, CheckoutCharge, BillingLedger, Payment, Subscription, EventPublication | Contratos, créditos, conciliação, estornos e comprovantes | Compras próprias exportáveis. Evidência financeira necessária permanece segregada; alteração/exclusão depende da política de retenção aplicável e das obrigações ainda existentes |
| EmailNotification, NotificationOutbox, TicketMail | Entrega e deduplicação de notificações | Mensagens do titular são suprimidas e conteúdo pessoal minimizado. Recibos de deduplicação preservados. Rotina de retenção reduz conteúdo terminal antigo; não apaga entregas incertas ou ainda em processamento |
| SupportTicket, SupportMessage | Atendimento solicitado pelo próprio titular | Chamados e conversas próprios exportáveis; removidos no encerramento elegível, sem afetar atendimento de outras contas |
| Profile photos / PrivacyAssetDeletion | Foto fornecida pelo titular e remoção no provedor | Enfileiramento atômico de exclusão de ativo com propriedade verificada; worker com lease e tentativas. Resultado concluído elimina URL e owner da fila; recibo técnico expira depois de 30 dias |
| ManagedImage, Event, InvitationRevision | Conteúdo e ativos de eventos da organização | Propriedade e referências de evento preservadas. Encerrar o perfil pessoal não autoriza apagar ativos usados por eventos ou dados de outras pessoas. Conteúdo organizacional histórico é tratado pela retenção da organização |
| PrivacyRequest, AuditLog | Comprovação de pedido, alteração crítica e prestação de contas | Identificador, papel, situação, motivos categóricos e datas; sem nomes, e-mails, códigos ou cópia de documentos. Fluxos administrativos de auditoria continuam autenticados |
| Sentry / métricas / limites | Diagnóstico, disponibilidade e abuso | Allowlist de dados de observabilidade; sem payloads pessoais, credenciais ou tokens. Métricas de ticket agregadas por evento e dependentes do consentimento existente |

## Como obter todos os dados

Os endpoints existentes ganharam métodos, sem criar um namespace de API paralelo:

- `GET /api/guest/account`
- `GET /api/organizador/conta/privacidade`

Sem query, retornam o manifesto de seções disponíveis. Para cada seção, use `?section=profile&limit=100`; a resposta contém `rows` e `next`. Continue com `after=<next>` enquanto houver cursor. Os limites aceitam 1 a 100 linhas. Cursors inválidos, operadores de Mongo, parâmetros desconhecidos e duplicados são recusados. A resposta não é armazenada em cache. A seção de mensagens exige `section=messages&ticket=<chamado próprio>`.

O botão reúne as páginas e conversas em `conviteplus-meus-dados.json`. Há um limite de 25 MB no download do navegador para evitar consumir toda a memória de dispositivos móveis; exportações maiores usam a mesma API paginada ou atendimento para obtenção em partes. O arquivo fica somente no dispositivo escolhido pelo titular. Não se cria link público permanente nem arquivo de exportação contendo dados pessoais no servidor.

Seções do convidado: perfil, sessões ativas sem tokens, atendimento, pedidos de privacidade, respostas, participação, reservas/recebimentos de presentes, ingressos, pedidos, transferências e seu histórico, convites, lista de espera e metadados de notificações. Organizador: perfil, sessões, atendimento, pedidos de privacidade, vínculos, consentimento de contato público, permissões de portaria, compras próprias, metadados de notificações e estado/datas do autenticador financeiro (`financialSecurity`). As sessões incluem a data da confirmação financeira, quando existente, sem a prova reutilizável.

## Concorrência e serviços externos

Verificar apenas a existência da conta dentro de uma transação não impede uma compra de começar ao mesmo tempo em que a conta é excluída. Os fluxos que criam obrigações ou registros pessoais agora atualizam `privacyGuard` no documento da conta. A exclusão escreve no mesmo documento. O Mongo resolve o conflito e a transação que repetir reavalia os requisitos atuais. Esse bloqueio abrange emissão/recuperação/cancelamento/check-in de ingressos, pedidos, transferências, reembolsos, RSVP, participação, lista de espera, reservas de presentes, abertura de atendimento e enfileiramento de notificações; checkout do organizador bloqueia usuário e organização antes de persistir o pedido. Uma mensagem de atendimento atualiza o chamado existente na mesma transação em que cria a mensagem; a exclusão disputa esse mesmo documento e impede mensagens órfãs.

Provas de exclusão e auditoria são gravadas na mesma transação. Falha em sua gravação reverte a limpeza. As coleções novas de solicitação e limpeza de ativos são inicializadas antes da transação. Cadastro, confirmação e recuperação do autenticador financeiro também disputam `User.privacyGuard`, impedindo a recriação de um fator ou desafio após a exclusão. Para fotos, a fila é criada na transação; somente o worker executa a exclusão externa, com propriedade validada e repetição em caso de falha. O JSON da API indica encerramento da conta, e a remoção no provedor é assíncrona até a fila ser processada.

Workers de e-mail revalidam titular e estado antes de enviar. Lembretes, outbox e avisos de ingresso fazem a gravação sob bloqueio do titular; avisos assíncronos de suporte revalidam a conta e a existência do chamado antes do SMTP. Mensagens novas são associadas ao accountId; registros legados por endereço só entram na limpeza quando esse endereço foi verificado. Uma mensagem já aceita pelo SMTP não pode ser recolhida. Não se testa essa situação enviando e-mails reais; os testes substituem somente o transporte externo.

Avisos manuais em lote também registram uma intenção por destinatário sob bloqueio da conta, imediatamente antes de cada envio. A conclusão atualiza somente essa intenção ainda em processamento; ela não insere novamente nomes ou e-mails depois da exclusão. Se a conta ou a resposta do evento deixou de existir, o destinatário é removido do envio. Falha em registrar o resultado após aceitação SMTP deixa um estado incerto para revisão, sem reenvio automático.

Recibos de imagens de evento ainda não vinculadas (`ManagedImage.eventIds` vazio) pertencem à organização ou à administração, não ao perfil pessoal. Não há remoção automática desses ativos no encerramento do último organizador. Eles integram a revisão de retenção da organização no provedor: a equipe deve conferir titularidade, estado e referências antes de excluir os ativos autorizados. Imagens referenciadas por eventos, compartilhadas ou pertencentes a outra organização são preservadas. O worker de fotos pessoais não é usado para apagar esses ativos organizacionais.

## Política de retenção

Os TTLs de provas técnicas permanecem explícitos: desafio MFA de cinco minutos; OAuth e OTP com sua validade existente; sessões administrativas de duas horas e demais sessões de oito horas. Validade é conferida na consulta, sem esperar pelo coletor assíncrono do Mongo. Dados terminais de notificações com mais de 90 dias são minimizados pelo worker, preservando os recibos de deduplicação e as entregas incertas. O prazo de 90 dias é uma decisão operacional do produto, não uma afirmação de prazo legal obrigatório.

Registros financeiros, conciliação, auditoria e conteúdo histórico da organização não recebem um TTL universal. A aplicação conserva os vínculos mínimos necessários, restringe o acesso e permite análise do pedido. A definição de bases legais e prazos por finalidade, atendimento a exceções de retenção, cópias de segurança e exclusão nas contas contratadas de provedores exige a política do controlador. O código não certifica conformidade jurídica nem transforma manutenção de integridade financeira em autorização para retenção indiscriminada. As ferramentas de exclusão/minimização implementadas oferecem a execução técnica dessa política; nenhuma rotina destrutiva foi executada em produção nesta entrega.

## Inventário fechado dos produtores de notificações e atendimento

A revisão abrangeu todas as referências e operações de criação dos seis modelos abaixo em `app`, `lib` e `features`, incluindo construtores, `create`, `insertMany` e upserts. Não foram alteradas as regras de registros financeiros.

| Modelo | Produtor efetivo | Proteção contra gravação após exclusão |
|---|---|---|
| EmailNotificationDB | `lib/email-scheduler.ts`: `attemptSend` e `recordSkip` | Transação com bloqueio da conta; criação vinculada a accountId. Sem conta, o recibo técnico de skip não contém nome, telefone ou e-mail |
| EmailNotificationDB | `lib/event-broadcast.ts`: `sendEventBroadcast` | Intenção transacional por conta/RSVP antes do SMTP; conclusão por atualização condicional, sem insert de PII após envio |
| NotificationOutboxDB | `lib/notifications/outbox.ts`: `enqueueNotification` | Bloqueio transacional do usuário organizador, compartilhado pelos gatilhos e pelo funil. Retry administrativo só altera um registro existente ainda elegível |
| TicketMailDB | `lib/ticketing/notices.ts`: `queueTicketNotice` / `queueOrderNotice` | Bloqueio da conta convidada ou da organização. Todos os emissores de ingresso, pagamento, transferência, cancelamento, espera e varreduras passam por esse produtor |
| RSVPChangeNotificationDB | `lib/rsvp-change-notification.ts`: `recordRSVPChanges` | accountId obrigatório; bloqueio da conta tanto com transação própria quanto com sessão fornecida. Callers: perfil, RSVP e presentes |
| SupportTicketDB | `lib/support-write.ts`: `createSupportTicketForAccount` | Criação e bloqueio do titular na mesma transação, usada pelo atendimento autenticado e pelo acesso de conta suspensa |
| SupportMessageDB | `app/api/atendimento/[id]/route.ts`: POST | Atualização do chamado existente e criação da mensagem na mesma transação; exclusão disputa o mesmo chamado |

Demais operações sobre esses modelos apenas consultam, minimizam, removem, marcam leitura, alteram estado ou concluem uma tentativa existente. Nenhuma delas faz upsert de dados pessoais fora dos produtores inventariados. Callbacks de e-mail ainda verificam titularidade e existência imediatamente antes do transporte; um aceite SMTP já ocorrido permanece fora do alcance da exclusão local.

## Verificação

`tests/integration/privacy.mongo.mjs` executa contra um replica set local descartável, com dois convidados e duas organizações, além de titulares descartáveis para concorrência. Verifica isolamento de exportação, limites/cursors, suporte e presentes, exclusão de dados próprios, preservação do outro papel, retenção de valores financeiros, bloqueio de obrigações, registro de solicitações, reautenticação e rollback por falha de comprovante/auditoria. Exercita emissão, outbox e abertura de suporte concorrentes com exclusão usando os bloqueios reais. Verifica que uma leitura antiga do destinatário não recria lembretes, que uma conta excluída não volta às filas, que e-mail não verificado não seleciona registros legados de outra pessoa e que retorno de checkout não autoriza exportação sensível.

O relatório da etapa 4 deve apontar o commit e a execução de CI em que esses testes passaram. O teste exige Mongo isolado e falha se o ambiente estiver ausente; não há sucesso obtido por ignorar cenários de banco. Casos de domínio e contratos das etapas anteriores continuam preservados.

A criação normal de sessão registra `authenticatedAt` explicitamente. Sessões legadas sem essa prova precisam de novo login para os novos recursos de privacidade; `createdAt` sozinho não é aceito, pois historicamente também podia representar restauração por retorno de checkout. O retorno de checkout continua marcado com epoch para impedir elevação de autenticação.
