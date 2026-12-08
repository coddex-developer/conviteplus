# Etapa 0 — migração Vitest

O primeiro piloto (run 48066371707) falhou em ERESOLVE: Vitest 5.1.2 exige @types/node ^22 ou >=24 e o projeto ainda usa ^20. O CI principal do mesmo commit aprovou (run 48066371627). Não usar --force nem --legacy-peer-deps.

O segundo piloto atualiza os tipos para a série 22, coerente com o Node 22 do CI, em checkout descartável. Gera lock candidato, instala com npm ci, audita, executa typecheck e quatro casos piloto. Depois executa o conjunto original, converte as importações node:test e a limpeza t.after em t.onTestFinished sem alterar assertivas, e exige paridade da contagem e aprovação integral do conjunto Vitest. MongoDB e Playwright não mudam. Os resultados e o patch candidato são publicados para revisão, mesmo se houver falha.

Nenhuma mudança definitiva em package.json, package-lock.json ou nos testes antigos até revisar e aplicar os artefatos aprovados. Não declarar migração concluída só pela existência do workflow. Se a conversão encontrar incompatibilidade, corrigir individualmente e repetir. Rollback: reverter o commit de preparação.
