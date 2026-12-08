# Etapa 0 — evidências e próxima caracterização

PR #39, commit 961116446d8d86842b8a7400ebb22fba91ef0133: Vercel, Security Review, CodeQL e Ticketing validation aprovados. Workflow de ingressos run 47990583086: npm ci, typecheck, node --test, integração MongoDB replica set, build flags off e Playwright concluíram com sucesso. Não inclui lint obrigatório, screenshots completos ou desempenho.

Este incremento adiciona auditorias ao CI, artefato com saídas reais, lint diagnóstico e testes de round-trip de todas as combinações do catálogo, paletas, efeitos e aberturas, incluindo IDs legados. Adiciona descoberta A1 documental. Sem mudanças de runtime ou novas permissões.

A validação do incremento depende dos novos checks. Os testes de schema não provam equivalência de pixels. B1 completo requer revisar as rotas delegadas a componentes filhos e layouts. A0 permanece aberto: capturas de convites e painéis, caracterização de fluxos/estados, migração do runner, lint obrigatório, performance, validação de concorrência e baseline versionada. Não realizar merge ou avançar em runtime antes do gate.

Rollback: reverter apenas o incremento. A lintagem é diagnóstica para não interromper as verificações existentes durante a medição da dívida. Não significa aprovação obrigatória.
