# Etapa 5 — entrega de convidado, compra e portaria

A auditoria anterior à implementação está em `ETAPA-5-convidado-auditoria.md`. Esta entrega aplica a fundação existente às jornadas de convidado, ajuda, descoberta de eventos, compra e entrada. O domínio de admissão e o domínio da lista de espera foram implementados em commits próprios, antes deste conjunto de interface.

## Resultado por jornada

| Superfície | Resultado |
| --- | --- |
| `/convidado` | Próximo evento e respostas pendentes aparecem antes da lista. Dados opcionais ficam acessíveis sem interromper o acesso com um modal. A lista continua percorrendo todas as páginas fornecidas pela API. |
| `/convidado/convites` e detalhe | Busca e situação ficam na URL; o retorno do detalhe preserva somente filtros internos permitidos. Datas usam o horário civil de São Paulo, com próximos eventos primeiro. |
| `/convidado/ingressos` | Pedidos em andamento e ofertas com prazo aparecem antes dos ingressos, agrupados por evento/data. A carteira só oferece retomada e código conforme a elegibilidade calculada no servidor. |
| Conta, segurança, notificações e entrada | Contato e acesso têm linguagem direta; sessões permanecem na área de segurança. Erros de acesso/código e notificações ficam visíveis junto à ação, com foco e anúncios acessíveis. |
| `/ingressos` e `/ingressos/[id]` | Filtros identificados, retorno aos resultados preservado, seleção e confirmação comuns a inscrições gratuitas, pagas e mistas. Um pedido criado aguarda pagamento; nunca recebe aprovação no cliente. |
| Oferta temporária da lista de espera | Uma vaga vinculada à conta, lote e preço, com prazo visível e mensagem de expiração. O aceite usa o fluxo comum e `waitlistOfferId`; ofertas não se misturam com outros itens. Após aceite pago, vale o prazo próprio do pedido. |
| Cancelamento gratuito | Confirmação explica a perda do ingresso e liberação da vaga. O cliente exige resposta válida; restrições de titularidade, uso e pagamento continuam no servidor. |
| Portaria do evento e `/portaria/[id]` | Resultado textual grande, titular/lote/número, duplicado com horário e responsável, pausa diante de resultado incerto e busca assistida autorizada. Câmera selecionável, lanterna quando suportada e decodificação local em Worker. |
| Página inicial e ajuda | Acesso explícito de quem recebeu convite; busca com rótulos, contagem e retorno aos filtros do artigo. Leituras de parâmetros ficam dentro de Suspense. |
| Convite publicado | Modelos, renderizadores, dados de design e CSS não foram alterados. RSVP recebeu estado de envio, erro junto ao formulário e foco após resposta. O componente permanece abaixo do orçamento de 704 linhas. |

## Garantias de comportamento

A seleção ainda não é uma reserva. A interface confere preço e cupom, pede confirmação e envia uma única mutação enquanto a operação está em andamento. Erros de preço pedem atualização; perda de conexão após envio encaminha à carteira, sem sugerir outro pagamento. O botão fixo de seleção deixa de aparecer após a criação de um pedido ou resultado incerto, para não disputar atenção com a próxima ação.

Uma oferta da fila é exibida somente a partir da leitura autenticada da própria conta. O resumo da carteira contém prazo e valor, sem o identificador de aceite. O detalhe recebe esse identificador pela leitura do servidor, e o servidor valida novamente destinatário, validade, preço, ambiente e reserva no aceite. A interface não prorroga o prazo nem confirma um pagamento.

A câmera processa quadros de até 960 pixels por dimensão, um por vez. Pixels não são enviados ao servidor. Quadros repetidos são bloqueados pelo mecanismo de leitura existente; câmera e Worker são encerrados quando a página fica oculta ou é desmontada. Autorizar entrada depende exclusivamente da resposta confirmada do servidor. Uma recusa comum limpa a identidade da leitura anterior; dados de duplicidade aparecem somente na resposta autorizada daquele ingresso/evento.

O glossário em `docs/glossario-copy.md` documenta a linguagem pública. A auditoria AST de copy verifica textos de interface e mensagens, sem proibir nomes técnicos em imports, identificadores, URLs, documentação ou contratos de API.

## Verificações realizadas

- **361 testes nativos passaram**, distribuídos em 63 arquivos, na worktree com os commits de domínio da lista de espera integrados.
- **TypeScript passou** e o lint das superfícies modificadas passou; permanecem os três avisos históricos de imagens da página pública de ingressos.
- **Build Turbopack completo passou**. Nenhuma configuração de build, tolerância visual ou referência publicada foi alterada.
- **26 capturas de componentes reais hidratados** verificaram início do convidado, compra, oferta e portaria em claro/escuro, 320 e 1440 pixels; estados de ação foram exercitados também em 390 pixels. Resultado: nenhum transbordamento horizontal e nenhuma violação axe nas regras WCAG A/AA selecionadas.
- **Sete fluxos interativos com transporte sintético** verificaram gratuito, misto, alteração de preço, resultado incerto, aceite de oferta, oferta vencida e sequência de admissão/apresentação de duplicado/recusa/pausa. A confirmação rápida repetida gerou uma única requisição; o estado pago permaneceu pendente.
- **Worker compilado de produção** foi executado no Chromium com a CSP real: leu QR sintético canônico, rejeitou quadro acima do limite e não gerou erro de script ou CSP. Testes nativos também verificam transferência de bytes, supressão de resposta antiga, prazo, encerramento e o jsQR real.
- O novo teste `tests/browser/guest-purchase-gate.spec.ts` exercita as páginas Next com as fixtures já existentes e respostas de mutação sintéticas. Autorização e consumo atômico permanecem cobertos pelo domínio e pela integração Mongo.

As capturas de componentes usam estilos e componentes reais, mas navegação e transporte sintéticos; não substituem o fluxo Next/Mongo completo. O encerramento integrado depende do CI com Mongo descartável, dos testes Next/Playwright, WebKit e das 70 referências de convite publicado sem alterações. Câmeras físicas, disponibilidade real de lanterna e validação ampliada com leitores de tela permanecem na homologação da etapa 6. Nenhum pagamento, envio real, ativação de produção ou publicação foi realizado nesta frente.
