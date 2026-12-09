# Integração da central de eventos com ingressos

O conteúdo funcional do PR #38 (`f094590c79551e069b4c437b0b06c2019d1442ed`) foi adaptado à implementação das etapas 0–5. Os componentes atuais, os contratos HTTP padronizados, as permissões e as proteções financeiras continuam sendo a base da integração.

## Comportamento

- A central reúne publicação e compartilhamento, pedidos, lotes, portaria, financeiro, cupons, lista de espera e configurações. O formulário de regras começa com os valores salvos. O estúdio de criação permanece responsável por ativar um evento novo.
- “Tirar do ar” define `publicationPausedAt`; “Publicar novamente” limpa esse campo. As duas operações mantêm o endereço, os limites, os prazos, os lotes e os ingressos existentes. Não alteram `EventDB.published` nem reabrem vendas encerradas.
- A transição exige um dono ativo da organização, um evento publicado e uma configuração habilitada sem cancelamento. A transação usa o mesmo `guestQuotaGuard` das reservas e registra auditoria apenas quando ocorre uma mudança de estado.
- Eventos pausados deixam de aparecer na vitrine e na página pública. Novas emissões gratuitas, novos pedidos, retomada de checkout, cotação de cupom, entrada na lista de espera e novas ofertas ficam bloqueados. Carteira, recuperação de ingresso, portaria, confirmação de pagamento e reembolsos mantêm seus contratos existentes.
- A lista de espera preserva a ordem e adia a oferta de novas vagas durante a pausa. Reservas já oferecidas mantêm a expiração prometida; a expiração libera a vaga uma única vez. Sair da fila continua permitido. E-mails de oferta verificam a publicação também imediatamente antes do envio. Durante a pausa, a mesma mensagem volta à fila, com próxima tentativa limitada à expiração; a republicação permite enviá-la sem duplicar sua chave. Ofertas retiradas ou vencidas continuam suprimidas.
- O relatório mostra a publicação pausada como próximo passo. O indicador de revisão financeira leva aos pedidos filtrados, mantendo o escopo da organização e do evento.

## Compatibilidade

O campo novo tem valor padrão `null`. As consultas com `publicationPausedAt: null` também atendem documentos antigos sem esse campo; esta integração não exige uma atualização em massa. O tratamento de origem das APIs do PR original foi substituído pelas proteções já existentes da etapa 3, sem reintroduzir os handlers antigos.

Nenhuma dependência, credencial, flag de produção, cobrança, migração de produção ou imagem de referência dos convites foi alterada por este port.

## Verificação local

- `next typegen` e `tsc --noEmit`: concluídos.
- Vitest dirigido: **44 testes aprovados** nos arquivos `ticket-publication`, `organizer-stage5`, `ticketing-waitlist` e `ticketing`, incluindo três ciclos consecutivos de adiamento, pausa antes e depois da renderização, republicação com a mesma oferta e expiração sem envio.
- ESLint nos arquivos alterados: nenhum erro; permanece um aviso preexistente de imagem na página pública.
- Auditorias de fronteiras, tamanho de componentes e controles: aprovadas.
- Contratos API: **131/131 arquivos e 198/198 métodos**, com o módulo OpenAPI atualizado.
- Sintaxe dos dois testes Mongo e descoberta Playwright: aprovadas. O novo fluxo de central é descoberto nos projetos desktop e mobile WebKit.

Os novos testes Mongo verificam pausa e retomada, manutenção da portaria, rejeição de novas reservas, FIFO e expiração das ofertas. A execução desses testes e do fluxo completo de navegador pertence ao CI com replica set e navegadores instalados. O audit visual opcional local não executou porque o binário Chromium dessa versão do Playwright não está instalado; esse resultado não foi contado como aprovação visual.
