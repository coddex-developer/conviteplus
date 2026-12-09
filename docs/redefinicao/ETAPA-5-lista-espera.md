# Etapa 5 — oferta temporária da lista de espera

## Mapa anterior à implementação

Base `473074c`. A lista existente registra inscrição/saída e envia aviso de disponibilidade, mas não reserva estoque. A compra gratuita e a paga já serializam alterações pelo evento e mantêm capacidade no evento e no lote; a conciliação de pagamentos libera reservas somente com evidência do provedor.

| Contexto | Estado observado | Complemento necessário |
| --- | --- | --- |
| `/ingressos/[id]` | Inscrição na fila e compra comum; aviso sem reserva | Oferta exclusiva, lote/preço e prazo visíveis; aceite pela compra existente |
| Carteira do convidado | Ingressos e pedidos; retomada de pagamento | Oferta pendente e destino de aceite; distinguir espera de reserva |
| `POST ticket-waitlist` | Entrar/sair, ordem de chegada | Saída libera oferta; reentrada vai ao final; legados mantêm antiguidade |
| `POST ticket` | Emissão gratuita transacional | Consumir uma reserva da oferta, com repetição sem segunda emissão |
| `POST ticket-order` | Carrinho e reserva de pagamento | Transferir a vaga da oferta para um pedido, preservando reconciliação e idempotência |
| Worker `ticket-notices` | Aviso depende de SMTP; nenhum TTL de reserva | Reservar, expirar, liberar e avançar a fila independentemente do envio |
| Cancelamento/privacidade | Remoção da inscrição não afeta estoque | Liberar ofertas ainda não aceitas sem tocar pagamentos existentes |

## Contrato de domínio

- Uma vaga por oferta; ordem estável por `joinedAt` e `_id`. As linhas legadas `waiting` e `notified` continuam elegíveis na ordem original.
- A oferta incrementa os contadores do evento e do lote na mesma transação que grava seu destinatário e um identificador novo. Não é um ingresso nem um pagamento.
- Prazo de até 15 minutos, limitado pelas janelas do evento e lote. Datas internas em UTC. O prazo é validado no servidor mesmo se o agendador estiver atrasado.
- O aceite exige conta ativa/verificada, evento, lote, preço atual e identificador da oferta. A quantidade é uma; a reserva passa ao ingresso/pedido sem novo incremento.
- A oferta paga registra o ambiente de origem e não pode ser aceita em outro ambiente. Cupom e preço final continuam sendo calculados no servidor. O prazo para aceitar uma oferta paga preserva os dois minutos mínimos exigidos pela criação do checkout antes do encerramento do lote/evento.
- A sequência de lotes é conferida quando a oferta reserva a vaga. Se um cancelamento reabrir o lote anterior, a oferta já alocada continua válida; a compra comum mantém a sequência. Status, preço e janela do lote reservado continuam obrigatórios no aceite.
- O aceite repete a elegibilidade após uma eventual transferência recebida: quem já possui ou detém ingresso ativo no evento não consome outra vaga da fila. Essa verificação ocorre sob o mesmo lock do evento e depois dos caminhos de replay, que não criam estoque nem ingresso adicional.
- Reservas já convertidas em pedidos seguem integralmente as regras atuais de expiração, evidência de pagamento e conciliação. A expiração da oferta não cancela um pedido financeiro.
- Enquanto houver espera anterior, uma compra comum não ultrapassa a fila. Ofertas expiradas, recusadas ou de contas inelegíveis liberam estoque e permitem o próximo atendimento.
- A reserva independe do e-mail. A mensagem expirada ou de outra versão da oferta é suprimida; logs/saúde trazem contagens e estados, sem dados pessoais.
- Nenhuma nova API ou flag financeira. Não haverá índice TTL que apague uma reserva sem liberar seus contadores.

## Operação e compatibilidade

O agendamento existente continua invocando `GET /api/cron/ticket-notices` com autenticação de máquina; a entrada assinada QStash mantém o mesmo destino. Com o módulo experimental habilitado, a reserva/expiração roda mesmo quando o envio de e-mails está desligado. Cada chamada faz até 25 iterações de processamento, com alterações de estoque transacionais e verificação das contas atuais. A aplicação não habilita agendador, credencial, provedor ou produção automaticamente.

O prazo da oferta é autoritativo no aceite e na leitura da carteira. Se o agendador atrasar, uma oferta vencida não pode ser consumida; o estoque permanece retido até a execução que o libera. `TicketWorkerHealthDB` registra `waitlist` separadamente dos e-mails, com data, resultado e contagens sem dados pessoais. O painel administrativo de ingressos apresenta esse estado, inclusive ausência de execução e atraso.

| Estado | Tratamento |
| --- | --- |
| `waiting` | Preserva a posição original; compra comum não ultrapassa a fila |
| `notified` legado | Passa a espera elegível sem redefinir `joinedAt`; o aviso antigo nunca vira prova de reserva |
| `offered` | Uma unidade contada no evento/lote e vinculada à conta + identificador exclusivo |
| `accepted` | Reserva transferida a ingresso/pedido; repetição não aloca outra unidade |
| `expired` | Prazo encerrado; liberação transacional permite atender a próxima pessoa |
| `withdrawn` | Saída, inelegibilidade, cancelamento ou desativação; oferta não aceita é liberada |

Reentrar após expiração ou saída coloca a conta no fim da fila. A identificação da nova oferta é diferente da anterior. Se a expiração deixou vagas comuns e não há espera anterior, o pedido de reentrada retorna conflito para que a pessoa consulte a disponibilidade, sem confirmar uma inscrição inexistente. Cancelamento e desativação da lista liberam ofertas não aceitas; a exclusão de conta faz a mesma liberação antes de remover os registros pessoais. Pedidos financeiros permanecem sujeitos aos bloqueios de privacidade e conciliação existentes.

### Contrato de compra

`POST /api/guest/events/[id]/ticket` aceita `waitlistOfferId` opcional somente em `action: "issue"`, junto de `lotId`. As ações `recover` e `cancel` rejeitam esse campo. `POST /api/guest/events/[id]/ticket-order` aceita o mesmo campo com uma linha/uma unidade ou com o formato legado equivalente. O destinatário vem exclusivamente da sessão autenticada. A oferta não é uma credencial de acesso independente.

O DTO autenticado usa `{ status, joinedAt, offer }`; a oferta ativa contém somente `{ id, lotId, priceCents, expiresAt }`. O identificador é um ObjectId hexadecimal de 24 caracteres e o prazo é ISO UTC. Oferta expirada ou aceita não expõe um aceite acionável no DTO. O frontend de compra/carteira pertence à frente convidado, que recebeu o contrato e os commits de domínio.

## Evidências de fechamento

- TypeScript, ESLint dos arquivos alterados, sintaxe do teste Mongo e `git diff --check`: aprovados.
- Suíte nativa completa: **350 testes em 60 arquivos aprovados**, incluindo dez novos testes de prazo, DTO, autenticação/escopo, limites do corpo, origem, quantidade, worker com e-mail desligado e supressão/revalidação de mensagens.
- Inventário/OpenAPI regenerados e verificados: **129 arquivos, 193 métodos declarados, 97 operações JSON**, sem método novo ou descoberto sem contrato. O schema limita o aceite de oferta a uma vaga e exclui o campo das ações de recuperação/cancelamento.
- Novo `tests/integration/waitlist.mongo.mjs`: **16 cenários de integração real**, incluindo FIFO legado, workers concorrentes, tentativa de outro destinatário/lote, aceite gratuito repetido, expiração/saída concorrente, reentrada, inelegibilidade, cupom e retomada pagos, ambiente, preço alterado, desativação, privacidade e rollback. Os dois casos da revisão independente exercitam lotes sequenciais e transferência recebida nas variantes gratuita e paga.
- O carregador da fixture importou os módulos reais de domínio e privacidade localmente sem acessar banco. MongoDB real não foi executado neste runtime; a execução do replica set descartável permanece como gate obrigatório na CI.
- Revisão independente resolveu os dois cantos descritos acima; após conferir os diffs e os cenários novos, o revisor não identificou outro bloqueador.

Não houve movimento de dinheiro real, envio de mensagens a destinatários reais, mudança de ambiente ou ativação de flags financeiras. A validação de navegador das telas integradas pertence à suíte da frente convidado e à CI do head consolidado.
