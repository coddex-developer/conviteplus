# Etapa 0 — Vitest adotado

Primeira tentativa (48066371707): ERESOLVE por @types/node 20. Segunda tentativa (48068452777): @types/node 22.20.7 e Vitest 5.1.2, instalação npm ci, auditoria com zero vulnerabilidades, typecheck e piloto 4/4 aprovados. A suíte antiga e a candidata aprovaram 145/145 casos em 22 arquivos, sem casos ignorados. A transformação preservou as assertivas, alterando apenas importações e limpeza de temporários.

Artefato 16170787308, SHA-256 fa1303ebfcc680e0d686784558b894c829ffe7d394cddf44817b82205c5fc631. O ZIP foi conferido e o patch comparado com a transformação esperada. A primeira tentativa de adoção foi recusada por falta de permissão de workflow do GITHUB_TOKEN; a segunda gravou apenas arquivos de teste/dependências (run 48069145937, commit 191e94604115dc5824964e9b781323a65b04a6a7). Este incremento troca o CI principal para npm test, publica o relatório e remove os workflows temporários de escrita.

MongoDB permanece em node:test e Playwright permanece independente. A aprovação do novo CI completo ainda é necessária. Para rollback, reverter este incremento e o commit de adoção em conjunto. Nenhum merge ou deploy de produção.
