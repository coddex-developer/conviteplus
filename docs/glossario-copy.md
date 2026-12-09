# Linguagem nas jornadas de convidado

O texto visível descreve a tarefa, a situação atual e a próxima ação. Nomes técnicos continuam corretos em código, documentação, logs e contratos de API; o teste de copy examina somente texto de interface, rótulos e mensagens das superfícies de convidado, entrada, compra e ajuda.

| Conceito interno | Texto na interface | Uso |
| --- | --- | --- |
| dashboard | Início, minha área, meus convites | O destino determina o rótulo. |
| checkout | Pagamento, continuar para o pagamento | Criar um pedido não confirma o pagamento. |
| OAuth | Entrar com Google, vincular Google | Explicar uma falha com alternativa de acesso por e-mail. |
| token de ingresso | Código de entrada | Não mostrar credenciais de sessão ou do provedor. |
| TTL de oferta | Confirme até [data e hora]; restam [minutos] | Informar horário de Brasília e consequência do término. |
| idempotência | Consultar o pedido existente | Evitar orientar a pessoa a pagar novamente após perda de conexão. |
| reconciliação | Conferência do pagamento | A situação final vem da confirmação do provedor. |
| worker / cron | Atualização em andamento | Detalhes da execução ficam na operação e na documentação. |
| dead letter | Atualização não concluída | Oferecer consulta ou atendimento, sem divulgar erro interno. |
| revogar transferência | Cancelar código de transferência | Explicar se a titularidade já mudou ou continua com a pessoa. |
| status | Situação, resposta, pagamento | Preferir o nome do que está sendo acompanhado. |

## Estados que não podem se confundir

- **Seleção:** ingressos e preço ainda serão conferidos. Selecionar não reserva uma vaga.
- **Inscrição gratuita confirmada:** o servidor emitiu o ingresso. A carteira contém o código de entrada.
- **Pedido criado:** existe um pedido com prazo para continuar. O ingresso pago ainda depende da confirmação do pagamento.
- **Pagamento em análise:** aguardar a conferência do pedido existente; não iniciar outro pagamento para os mesmos ingressos.
- **Lista de espera:** a pessoa está na fila; ainda não há ingresso nem uma vaga reservada.
- **Oferta de vaga:** o servidor reservou uma vaga para aquela conta, por prazo limitado. Uma oferta não pode ser compartilhada ou misturada com outras vagas.
- **Oferta aceita:** a emissão gratuita ou o pedido pago já foi criado. O pedido pago passa a ter seu próprio prazo de pagamento.
- **Prazo encerrado:** a vaga pode passar para a próxima pessoa. Consultar o resultado de uma confirmação em trânsito antes de tentar outra inscrição.
- **Entrada confirmada:** o servidor confirmou o consumo atômico do ingresso para aquele evento.
- **Ingresso já utilizado:** mostrar o registro anterior, com horário e responsável, apenas para equipe autorizada daquele evento.
- **Resultado não confirmado:** interromper novas leituras e consultar o histórico. Leitura de QR por si só não libera a entrada.

Erros devem permanecer próximos da ação e ser anunciados por tecnologia assistiva. Contadores de segundos não são anunciados a cada atualização. Cores e ícones acompanham uma descrição textual; nenhuma decisão depende apenas de cor, vibração ou som.
