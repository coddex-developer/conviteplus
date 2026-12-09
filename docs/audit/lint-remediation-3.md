# Correções incrementais de lint — lote 3

O lote 1 foi validado: run 48061933746, 13 erros e 9 avisos (antes: 19 e 12); 138 unitários, integração e 100 testes de navegador aprovados. Lote 2 passou em unitários, integração, build e segurança; navegador ainda em execução ao preparar este commit.

Este lote estabiliza a dependência do efeito de atualização de QR usando useCallback e mantém a exclusão da propriedade predecessora imutável ao atualizar lotes. Centraliza o bootstrap gtag em um helper com uma exceção local, explícita, de prefer-rest-params: o protocolo externo recebe um objeto Arguments, não um Array. O novo teste verifica forma e ordem de comandos; não envia dados de marketing.

ESLint passa a bloquear CI por qualquer erro, preservando o relatório JSON também quando falhar. Avisos de imagens permanecem visíveis; otimização de imagens exige regressão visual e análise de carregamento, não simples supressão de regras. Se houver erro remanescente o gate falhará, e a correção deverá ocorrer antes do merge. Não muda autorização, pagamentos, estoque, flags ou schema. Rollback: reverter este commit.
