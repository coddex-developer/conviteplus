> Histórico dos incrementos iniciais. O estado atual, incluindo migração completa dos controles, tema compartilhado e CSS modular, está em [ETAPA-1-fechamento.md](./ETAPA-1-fechamento.md). As pendências narradas abaixo registram o momento de cada incremento.

# Componentes e composição — incremento 3

Corrigido lint de document.cookie usando efeito dedicado. Catálogo isolado amplia controles: checkbox, radio, switch, tabs Base UI, disclosure de ações com Escape e foco, popover disclosure, tooltip, calendário dentro de diálogo nativo, seleção de data com limites, stepper, form section, toolbar, mensagens, avatar, copy, formatadores centavos e São Paulo, paginação e DataTable de coleção limitada com busca/ordenação/paginação/cartões mobile e estados loading/empty/error. Navegação, calendário e tabela são demonstrações operantes, não integração com APIs.

Contratos: PageShell/PageHeader, FormSection, Toolbar e Stepper compõem cabeçalho/formulário; DataTable client-side serve somente coleção já limitada. Listas reais exigem adapter de cursor no servidor, filtros URL e seleção de lote conforme Fase 5. Dropdown de ações usa disclosure com botões comuns, não ARIA menu; tooltip acessível por hover/foco ainda precisa validar Escape e mobile. Calendário precisa validar teclado e largura 390/320, persistência de rascunho ainda fora do escopo. Drawer/sheet, estado offline, bibliotecas de ícones, migração de legados, CSS modularizado e lint incremental ainda pendentes. Não afirmar conclusão integral nem alterar convites; gate da etapa 0 continua aberto.

Validação: testes dos formatadores e cenários Playwright de seleção, busca, vazio, paginação, menu, abas e calendário. CI ainda não confirmado.
