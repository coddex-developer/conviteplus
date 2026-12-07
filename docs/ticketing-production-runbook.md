# ConvitePlus — liberação e recuperação operacional
A branch interna não autoriza ativação financeira nem modificação de produção. Esta é a sequência de homologação, com responsáveis e evidências reais.

## Separar ambientes
- Usar Preview com banco MongoDB e credenciais próprias. Não copiar dados pessoais, tokens, chaves ou segredos da produção.
- Vendas reais apenas em produção, após confirmação do provedor, revisão de comissões, webhook, conciliação, estorno e liberação de reservas. O flag TICKETING_LIVE_READY não deve ser definido enquanto houver pendência.
- Conferir a autorização de cada API e a pausa de novas vendas sem desligar conciliação e portaria.

## Backup, recuperação e índices
1. Pausar novas vendas e alterações operacionais; garantir que nenhuma instância, worker ou script continue escrevendo nas coleções afetadas durante a janela. Não desativar permanentemente a conciliação.
2. Resolver todos os pedidos pendentes, reservas em revisão, reembolsos e divergências. Não converter pedidos de teste em reais.
3. Criar um snapshot/backup consistente pelo provedor do MongoDB ou exportação autorizada. Armazenar criptografado, com acesso restrito, retenção e identificação do backup. Nunca enviar arquivo ou URI ao GitHub.
4. Restaurar em banco separado com credenciais próprias. Conferir contagem de coleções, IDs, índices e amostras de integridade; executar testes de emissão, conciliação, portaria e regressão. Anotar o identificador e evidência do restore.
5. Executar `node scripts/migrate-ticket-indexes-production.mjs` com MONGODB_URI e TICKETING_MIGRATION_DATABASE configurados por segredo local. O padrão é leitura, sem escrita.
6. Somente após autorização explícita de produção, backup validado e janela de manutenção: configurar TICKETING_MIGRATION_BACKUP_REFERENCE, TICKETING_MAINTENANCE_CONFIRMED=true e TICKETING_SALES_PAUSED=true. Executar `node scripts/migrate-ticket-indexes-production.mjs --apply NOME_EXATO_DO_BANCO`. O script recusa pedidos não reais e pendências. As novas restrições únicas são criadas antes de remover a antiga.
7. Conferir índices e contagem, validar toda a aplicação, habilitar compras múltiplas por ambiente e reabrir vendas somente após aprovação. Rollback: pausar, preservar evidências, restaurar snapshot em outro banco e reconciliar operações posteriores com Mercado Pago antes de trocar conexão. Nunca apagar dados indiscriminadamente.

## Filas
QStash é opção avaliada para agendamento assinado e retentativas. MongoDB permanece a fonte de verdade, com leases, deduplicação e estado de entrega. Não executar agendadores duplicados sem validar idempotência e capacidade. Usar credenciais separadas e configurar monitoramento de atraso, erros e dead-letter. Documentação: https://upstash.com/docs/qstash/features/schedules e https://upstash.com/docs/qstash/quickstarts/vercel-nextjs.
SMTP ambíguo deve ser revisado; não reenviar automaticamente uma mensagem cuja entrega pode ter sido aceita.
GitHub Actions é alternativa de baixa carga, mas agendamentos não são SLA. Não configurar produção com o segredo de homologação.

## LGPD e segurança
- Minimizar dados, não registrar QR, OAuth, cookies, corpos de pagamento ou dados de cartão. Definir retenção de logs e incidentes. Restringir acesso por função e evento; revisar permissões e revogação.
- Rever termos, transparência de comissão e cancelamento, aviso de privacidade e direitos do titular; validar bases legais, subprocessadores e transferências internacionais com responsável jurídico. A documentação não equivale à certificação LGPD.
- Ativar e verificar regras do Firewall Vercel conforme plano, proteger APIs de autenticação e pagamento, monitorar picos. Testes de carga apenas em ambiente isolado.
- Antes de habilitar telemetria externa, revisar retenção e subprocessamento; enviar apenas métricas e erros sem dados pessoais.

## Aceitação
Registrar comprovante de OAuth real, compra de valor controlado autorizada pelo titular, validação de split e repasse, reembolso confirmado, webhook repetido, concorrência e reserva abandonada; não usar dinheiro real automaticamente no CI. Verificar câmera e som em iPhone e Android físicos, navegadores, acessibilidade, convites tradicionais, três dashboards, e-mails de destinatários consentidos, rollback e alertas.

## Carteiras externas
Google Wallet: preparar conta de emissor, classe genérica aprovada e conta de serviço autorizada. Configurar GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_CLASS_ID, GOOGLE_WALLET_SERVICE_EMAIL, GOOGLE_WALLET_PRIVATE_KEY e GOOGLE_WALLET_PUBLIC_ORIGIN somente em produção. Ativar GOOGLE_WALLET_ENABLED após revisão. O cartão é informativo, sem QR, e abre a carteira autenticada. Não habilitar barcode na classe nem usar o cartão como prova de entrada. Um cartão salvo pode permanecer após transferência ou cancelamento, sem efeito na portaria. Referência: https://developers.google.com/wallet/generic/use-cases/jwt
Apple Wallet: integração informativa com passkit-generator 3.7.0 e override restrito Joi 17.13.9, auditados. Configurar APPLE_WALLET_PASS_TYPE_ID, APPLE_WALLET_TEAM_ID, APPLE_WALLET_SIGNER_CERT, APPLE_WALLET_SIGNER_KEY, APPLE_WALLET_WWDR_CERT, APPLE_WALLET_PUBLIC_ORIGIN e, se necessário, APPLE_WALLET_KEY_PASSPHRASE; ativar APPLE_WALLET_ENABLED somente após validar certificados reais. Não contém QR ou credencial de entrada. Validar instalação em iPhone físico. Referência: https://developer.apple.com/wallet/get-started/

## Critérios de encerramento
- Alterações de evento antes do início exigem confirmação do proprietário. Bloquear com entradas registradas ou pedidos pendentes. Alterações com inscritos requerem avisos habilitados. A fila não garante entrega.
- Lembretes de até 24 horas e relatório após o horário explícito de término são processados por lotes; conferir atraso da fila sob carga. O relatório aponta para o painel atualizado, não certifica repasse.
- Testes no replica set descartável e navegadores emulados não demonstram capacidade de produção nem certificação de segurança. Validar pico esperado, latência e operação física em iPhone/Android.
