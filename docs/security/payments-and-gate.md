# Webhooks, pagamentos e portaria

## Assinatura e reconciliação

Webhooks exigem HMAC válido para a identidade canônica do recurso, `x-request-id` e timestamp. Parâmetros duplicados/ambíguos, assinaturas malformadas e timestamps adiantados além da margem de relógio são rejeitados. O ID precisa vir do parâmetro assinado; um corpo JSON sem esse parâmetro não supre a assinatura.

Não se aplica uma janela de dez minutos para o passado: o Mercado Pago documenta reentregas após quinze minutos e novas tentativas em intervalos de horas. Rejeitá-las invalidaria pagamentos legítimos. A proteção contra replay é uma coleção durável de recibos, com chave derivada de escopo, ambiente, recurso, request ID e assinatura. A posse de um recibo é atômica, concorrentes recebem resposta temporária com `Retry-After`, falhas podem tentar novamente e recibos processados não repetem efeitos. O lease admite recuperação de worker interrompido; a idempotência de domínio permanece necessária para uma execução que ultrapasse o lease.

A assinatura autoriza consultar o provedor. Aprovação continua dependendo da identidade do pedido, valor, moeda, vendedor/collector, ambiente e estado confirmados na API do provedor; transações e chaves únicas protegem créditos e pagamentos. Testes cobrem duplicação, concorrência, falha/retry, isolamento entre ambientes, inconsistência de collector e rollback. Logs registram código fixo de falha; não persistem a mensagem arbitrária da API, assinatura ou corpo integral.

Referência oficial: [Webhooks Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-orders/resources/notifications/webhooks). O teste usa serviços simulados e Mongo descartável; não executa cobranças nem afirma homologação de credenciais reais.

## Portaria

Tokens e QR continuam opacos, protegidos por hash, com validade curta e conferência online atômica. Nada no contador local substitui o servidor. A entrada manual registra ação própria na auditoria; erros e alertas não exibem o token.

Novas autorizações de equipe duram trinta dias, podem ser revogadas imediatamente e são conferidas a cada requisição. Proprietário, colaborador e operador externo têm caminhos explícitos. Uma autorização externa dá acesso à portaria do evento específico; não concede acesso à lista geral de convidados ou ao financeiro. Grants históricos sem `expiresAt` permanecem válidos até revogação/renovação para não bloquear eventos existentes; a renovação grava prazo. O registro de histórico não é apagado por TTL.

Recusas repetidas são auditadas com motivos limitados e alerta a partir de dez recusas nos últimos quinze minutos. A portaria e a página de prontidão mostram o alerta. Esse sinal orienta revisão humana; não cancela ingressos válidos automaticamente.

`tests/browser/security-authorization.spec.ts` testa as sessões reais de proprietário, colaborador e conta de outra organização, grants ativos/expirados/revogados e o limite do operador externo. `tests/integration/security-boundaries.mongo.mjs` testa persistência, concorrência e preservação da auditoria. Testes de check-in existentes continuam cobrindo uso único e rollback.
