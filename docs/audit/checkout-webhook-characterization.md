# Caracterização do webhook de cobrança — Etapa 0

O novo arquivo tests/checkout-webhook.test.mjs executa a rota existente com a validação HMAC e os schemas reais, dependências de persistência e provedor substituídas por doubles locais. Não realiza chamadas ao Mercado Pago, não usa credenciais reais, não grava pagamentos nem dispara e-mails.

Casos: assinatura inválida/duplicada, corpo inválido e ID divergente, tipo ignorado, divergência de ID/recebedor/ambiente na resposta do provedor, consulta por modo, uso do pagamento consultado em vez dos dados informados no corpo, referência de pedido inválida, sondagens/configuração ausente, falha do provedor.

Limites: a chamada à conciliação é observada, não executada por este arquivo. Não comprova idempotência transacional da conciliação nem entrega de webhook real. O teste de republicação e a integração MongoDB existentes continuam obrigatórios; pagamentos reais permanecem desativados nesta etapa. Revisão de replay, validade temporal da assinatura e logging de notificações ignoradas deve ocorrer na etapa de segurança com testes específicos, sem mudar silenciosamente contratos na auditoria.

O resultado depende do CI do commit que adiciona estes testes. Não marcar como aprovado antes da execução.
