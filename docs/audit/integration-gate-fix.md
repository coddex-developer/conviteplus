# Etapa 0 — correção do gate de integração

Commit aa63b29: Vercel, CodeQL, Security Review, typecheck e unitários aprovados; integração MongoDB falhou antes de executar devido a SyntaxError: Identifier 'scans' has already been declared (linha 230). Run 48060752079 / job 147457885218. Não houve medição de carga nesse run.

Este incremento renomeia a variável local do novo cenário para loadScans sem alterar as assertivas. Adiciona node --check antes da integração. O lint diagnóstico retornou exit 1, com 19 erros e 12 avisos no run citado; continue-on-error ocultava a falha no indicador do step. O novo step exporta relatório JSON e imprime a contagem, sem tornar o lint obrigatório antes da quitação da dívida. Não se presume que os 31 achados sejam todos introduzidos neste PR nem que tenham sido corrigidos.

Validação: novo CI deve executar integração, build, navegadores e gerar artefatos. Não mergear até os gates. Nenhuma mudança no runtime, dados ou dependências.
