# Etapa 0 — rede de segurança

Base: 72f3fa00a120d49341ac2e613907062b2eefb6f8.

## PR inicial
- Inventário estático da UI e telas, baseline parcial e testes unitários do auditor.
- Sem mudança de runtime, dependências, dados, configuração financeira ou deploy de produção.
- Risco: sinais léxicos não representam a renderização; revisão manual obrigatória.
- Rollback: reverter o commit de auditoria.

## Gate de saída (não atingido)
- Executar node --test tests/audit-ui.test.mjs e node scripts/audit-ui.mjs / node scripts/audit-screens.mjs sobre checkout completo.
- Caracterizar contratos de RSVP, autorização, créditos, pagamentos, ingressos e conteúdo rico.
- Capturar screenshots determinísticos de 26 modelos e variações, mobile 390/desktop 1440, claro/escuro e rotas dos painéis.
- Validar lint, typecheck, todos os testes existentes, integração Mongo replica set, Playwright/a11y e build. Migrar runner sem perder casos.
- Medir LCP/CLS, bundle e concorrência em ambiente isolado.
- Não avançar para refatorações de UI/runtime até evidências e revisão. Não habilitar pagamentos reais nem modificar master.

## Comandos de auditoria
node scripts/audit-ui.mjs
node scripts/audit-screens.mjs
node --test tests/audit-ui.test.mjs

Resultados gerados devem ser revisados e versionados; o baseline inicial parcial não é prova de testes executados.
