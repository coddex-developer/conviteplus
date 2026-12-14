# Participação assistida de convidados

## Objetivo

Permitir que convidados de eventos tradicionais participem mesmo sem conta, e-mail, telefone ou acesso à internet, sem transformar o telefone em uma credencial de autenticação.

| Modalidade | Cadastro e resposta | Conta |
| --- | --- | --- |
| Digital | O próprio convidado responde ao convite | E-mail verificado ou Google, quando habilitado |
| Assistida | O organizador registra a resposta recebida por outro meio | Não exigida |
| Híbrida | Um cadastro manual é posteriormente associado a uma conta | Vinculação após autenticação e resposta pelo convite individual |

## Manual do organizador

1. Abra um evento tradicional publicado e ativo, acesse **Convidados** e selecione **Adicionar convidado**.
2. Informe o nome e, opcionalmente, o telefone com DDD. Não invente um e-mail para a pessoa.
3. Selecione Pendente, Vou, Talvez ou Não vou. Na confirmação assistida, registre adultos e crianças acompanhantes (sem contar o convidado principal), origem da resposta e perguntas personalizadas disponíveis.
4. Salve e acompanhe separadamente a situação da resposta e a vinculação da conta.
5. Para pessoas que desejem acesso digital posteriormente, gere um convite individual a partir do cadastro existente. Se o recurso estiver habilitado e o evento estiver ativo, o link pode ter um e-mail definido ou, para um cadastro sem conta, ser emitido sem e-mail.
6. Compartilhe diretamente com o destinatário. Se houver um número de celular válido, o botão de WhatsApp abre o aplicativo para envio manual. Revogar ou reemitir invalida o link anterior.

Exemplo: Dona Maria informa por telefone que vai à festa com um adulto. O organizador registra a resposta Vou, um acompanhante adulto e a origem Ligação. O cadastro representa duas pessoas, não exige conta e pode permanecer manual durante todo o evento.

### Presentes e chegada

- Com a lista de presentes ativa, abra as ações de um presente físico disponível e escolha Reservar para convidado. Busque pelo nome de um convidado sem conta vinculada que não tenha recusado a participação. Confirme a reserva e acompanhe a origem, data e nome.
- Confirme o recebimento quando o presente chegar. É possível liberar uma reserva assistida ainda sem conta associada. A reserva acompanha o cadastro quando ele for vinculado.
- Pix não é uma reserva física e não tem conciliação automática por esse fluxo.
- No dia do evento, pesquise o nome na lista de convidados confirmados e selecione Registrar chegada. Desfazer chegada corrige um registro equivocado. O registro é do convidado principal, não dos acompanhantes individualmente.
- Não confunda presença confirmada com chegada registrada. O fluxo de ingressos e QR Code permanece separado.

## Segurança e regras de vinculação

- A conta precisa estar ativa e ter e-mail verificado. Telefone é contato, não prova de identidade.
- O convite individual é restrito a um evento e cadastro específico; o servidor valida o token, validade, revogação e destinatário. O token é armazenado como hash.
- Links com e-mail definido têm validade configurável de 1 a 90 dias; sem e-mail, no máximo sete dias. O primeiro usuário autenticado que concluir a vinculação de um link sem destinatário pode assumir o cadastro. É indispensável compartilhar em privado; um link encaminhado pode ser usado por outra pessoa antes do destinatário correto.
- A associação é feita na transação da resposta, com verificação do estado do cadastro e do convite. O índice por evento e conta impede a repetição da mesma conta. O vínculo não depende de comparação de nomes ou números de telefone.
- Se alterações da resposta estiverem bloqueadas e já houver uma resposta manual, o fluxo de vínculo preserva essa resposta. Se alterações forem permitidas, a pessoa pode registrar outra resposta dentro das regras do evento.
- A emissão de outro link ou a revogação não remove uma conta já vinculada. Não há fusão automática de registros nem desvinculação corretiva nesta versão; em caso de erro, solicitar orientação do suporte antes de excluir registros.
- Toda operação do organizador deve validar organização, evento e cadastro; limites de plano, publicação ativa e limites de acompanhantes continuam aplicáveis.
- A lista pública de presentes não devolve nomes nem identificadores das reservas de terceiros.

## Referência técnica

| Arquivo / rota | Responsabilidade |
| --- | --- |
| `models/RSVPDB.ts` | Cadastro do evento, associação opcional da conta, resposta, acompanhantes, origem assistida, observação e chegada |
| `models/IndividualInvitationDB.ts` | Token em hash, destinatário opcional, possibilidade explícita de vínculo, validade e revogação |
| `models/GiftItemDB.ts` | Reservas e entregas, identificação de conta ou cadastro do evento e origem assistida |
| `lib/organizer-attendance.ts` | Operações de cadastro, confirmação, chegada e auditoria |
| `lib/individual-invitations.ts` | Resolução de convites e política de destinatário |
| `POST/PATCH /api/organizador/eventos/[id]/convidados` | Cadastro, edição e atualização de chegada; PATCH recebe o ID em `convidado` |
| `POST/DELETE /api/organizador/eventos/[id]/convites` | Emissão e revogação de links individuais |
| `POST /api/rsvp/[eventId]` | Resposta autenticada e vinculação do cadastro |
| `GET /api/organizador/eventos/[id]/presentes?q=...` | Busca limitada a cadastros elegíveis do evento |
| `POST /api/organizador/eventos/[id]/presentes` | Reserva assistida, liberação e demais operações de presentes |
| `lib/notification-center/feed.ts` | Exibição da atividade de vinculação na central de notificações |

A origem assistida usa `assistedChannel`, `assistedAt` e `assistedNote`. A chegada usa `checkedInAt`. As reservas assistidas utilizam `guestId`, `assisted` e `reservedAt` e recebem o `accountId` quando o vínculo é concluído. Cadastros antigos continuam legíveis com os campos opcionais. Não é necessário criar contas artificiais.

## Checklist de homologação

- Criar dois cadastros sem telefone, confirmar um deles com adultos/crianças, testar limite do plano e limite de acompanhantes.
- Verificar evento e organização incorretos, sessão ausente, evento arquivado e publicação expirada.
- Emitir link com e sem destinatário, testar expiração, revogação, tentativa com outra conta e duas tentativas concorrentes de vinculação.
- Testar conta que já respondeu ao evento, resposta manual bloqueada, resposta modificável e preservação de reservas.
- Reservar a última unidade simultaneamente por dois caminhos, tentar duplicidade, liberar reserva assistida e confirmar recebimento.
- Conferir se a lista pública não revela dados de quem reservou.
- Registrar e desfazer chegada, confirmar que não altera o RSVP, testar convidado pendente e eventos de ingressos.
- Conferir notificações, busca, textos e acessibilidade em celular e computador.
- Executar lint, inventário OpenAPI, typecheck, testes unitários, transações MongoDB e build antes de liberar em produção.

## Ajuda ao usuário

A central de ajuda inclui artigos em Markdown para participação assistida, vínculo posterior, reserva de presentes e chegada. Conteúdo personalizado no banco com o mesmo slug tem prioridade sobre o conteúdo padrão, portanto a publicação não substitui artigos já editados no painel administrativo.
