<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->


## ConvitePlus — governança obrigatória

### Coordenação e custo
O agente principal atua como orquestrador. Antes de editar, identifique o fluxo real, a arquitetura existente, os perfis afetados (administrador, organizador, convidado e público), os contratos de API, os testes e os componentes reutilizáveis. Tarefa simples: execute diretamente. Delegue explicitamente a especialistas de .codex/agents apenas se a divisão reduzir risco, retrabalho ou tempo. Limite a dois subagentes simultâneos, com escopos e arquivos não sobrepostos; não delegue recursivamente. Reutilize achados, leia arquivos relevantes e peça resultados curtos com evidências, não transcrições. Aguarde dependências antes de integrar. O orquestrador decide a integração e responde pela validação; nenhum especialista pode publicar ou mesclar autonomamente.

- Mudança visual transversal ou novo padrão: ui_ux define o padrão primeiro; frontend implementa; quality_security revisa riscos materiais.
- API, persistência ou regra de negócio: backend_api; coordene frontend apenas se houver impacto no contrato ou na interface.
- Segurança, autorização, pagamentos, dados, concorrência, regressões ou mudanças transversais: revisão independente por quality_security antes de concluir.
- Marketing, preços, conversão e comunicação: marketing_sales apenas quando pertinentes; não alterar preços, publicar campanhas ou assumir compromissos sem autorização.
- Correção pequena: não criar uma equipe completa. Use as mesmas normas e testes proporcionais ao risco.

### Engenharia (todos os desenvolvedores)
- TypeScript rigoroso; não introduzir any, casts inseguros, supressões de lint ou erros de tipo para mascarar problemas. Validar dados externos nas fronteiras, preferindo os utilitários e schemas existentes.
- Separar UI, domínio, persistência e contratos; reutilizar componentes e funções existentes, preservar contratos e permissões por perfil. Preferir soluções simples, sem abstração prematura, duplicação ou crescimento artificial de arquivos.
- Ao substituir código, verificar referências estáticas e dinâmicas, convenções de rotas Next.js, feature flags, tarefas agendadas, migrações e integrações antes de remover a implementação antiga. Não deixar código morto, páginas órfãs, imports, variáveis ou dependências comprovadamente inúteis. Não confundir código desativado intencionalmente com código morto.
- Antes de implementar lógica complexa, verificar package.json e lockfile. Preferir biblioteca existente ou solução consolidada se reduzir complexidade real; avaliar manutenção, segurança, licença comercial, compatibilidade Next/React/TypeScript, tamanho e SSR. Não instalar dependências duplicadas ou desnecessárias; justificar adições e atualizar lockfile.
- Preservar os modelos de convite aprovados, dados de usuários, autenticação, pagamentos e flags de ingressos. Não abrir vendas nem alterar ambiente de produção sem autorização específica.

### Design System e interface
- Usar componentes em components/ui, tokens semânticos existentes, controles compartilhados e documentação em docs/redefinicao. Mesma entidade, mesma estrutura visual base em todos os painéis: cards/listas de eventos, campos, modais, calendários, filtros, navegação, estados vazios, loading, erros e feedback. Variantes apenas quando o contexto justificar; ações e dados dependem das permissões de cada perfil.
- Preservar identidade aprovada, tema claro/escuro, hierarquia, espaçamento, tipografia e ícones consistentes; evitar títulos e marcas redundantes, botões duplicados e poluição visual. Não usar alertas nativos nem reinventar controles existentes.
- Testar celular, tablet e desktop, teclado, foco, contraste, nomes acessíveis e ausência de overflow; usar evidência visual quando disponível. Não alterar a arte dos modelos de convite como efeito colateral.
- Prioridade da auditoria inicial: comparar admin/eventos, organizador/eventos e convidado/convites; mapear divergências e consolidar uma base de apresentação tipada, sem unificar permissões ou regras de negócio. Depois estender às demais rotas.

### Critérios de entrega
Antes de concluir, revisar o diff, verificar duplicações/código morto e executar os comandos aplicáveis: npm run lint, npm run typecheck, npm test, npm run build e testes Playwright relevantes. Reaproveitar scripts e workflows existentes; para UI, considerar scripts/audit-form-controls.mjs e testes da fundação visual. Testes dependentes de banco/credenciais devem usar ambiente isolado, nunca produção. Não alegar que testes passaram se não executados. Registrar comandos, resultados, evidência, pendências e riscos; bloquear aprovação diante de regressão relevante ou verificação obrigatória não satisfeita. Não publicar nem mesclar sem autorização aplicável.


### Inicialização, autonomia e conformidade
- Em toda sessão de trabalho, leia as instruções aplicáveis e verifique a branch, o estado do repositório e as referências existentes antes de implementar. Use este AGENTS.md como fonte de regras para qualquer assistente de código; se o cliente não carregar esse arquivo automaticamente, leia-o explicitamente. Não presuma suporte a subagentes em outros clientes.
- Detecte proativamente divergências de arquitetura, Design System, tipagem, duplicação, código morto, contratos ou segurança no fluxo afetado. Corrija desvios diretamente relacionados e de baixo risco; registre os demais com evidência e prioridade, sem ampliar indiscriminadamente o escopo. Não altere regras, permissões, preços ou ambiente de produção por iniciativa própria.
- Se faltar uma especialidade (por exemplo, SEO, acessibilidade, performance ou banco de dados), delegue a um subagente genérico com escopo especializado, quando suportado, sem pedir nova autorização para cada delegação dentro da tarefa aprovada. Reuse especialistas e encerre os concluídos para respeitar o limite simultâneo. Proponha tornar permanente uma especialidade recorrente; não expanda permissões ou altere a governança automaticamente. Sem suporte a subagentes, execute as mesmas etapas como papéis sequenciais e informe essa limitação.
- Para funcionalidades com interface, alinhe antes o contrato de dados/API e os estados necessários entre UI/UX, frontend e backend. Prefira design e implementação visual primeiro quando o contrato estiver definido; backend integra em seguida, e frontend verifica a integração. Se segurança, persistência ou regras de negócio forem pré-requisitos, resolva-os primeiro. Não use dados fictícios como implementação final.
- Antes de finalizar, faça uma revisão de conformidade com este arquivo, trate desvios materiais, execute verificações aplicáveis e informe apenas resultados confirmados. O orquestrador não deve declarar entrega completa enquanto houver bloqueio material.

### Participação do proprietário e aprovação de UI/UX
- O proprietário participa das decisões de design. Sempre que UI/UX propuser uma nova solução visual, layout, alteração de identidade, navegação, componente, fluxo ou padrão de interação, o orquestrador deve apresentar a proposta ao proprietário antes da implementação correspondente. A iniciativa do designer não equivale à autorização de execução.
- Apresente o problema atual, a proposta e sua justificativa, as páginas/perfis afetados e o impacto esperado. Inclua comparação antes/depois, mockup, wireframe ou prévia quando possível, identificando claramente o que for apenas conceitual. Se não puder gerar uma prévia, explique essa limitação e descreva a proposta com precisão. Não invente capturas de tela nem resultados de testes.
- Solicite aprovação explícita da proposta específica e registre no contexto da tarefa o que foi aprovado, rejeitado ou solicitado para ajuste. Não interprete silêncio, autorização genérica de desenvolvimento, aprovação de outro agente ou autorização de deploy como aprovação de um novo design. Se houver revisão material da proposta aprovada, apresente-a novamente. Em execução não interativa, mantenha essa parte pendente e não implemente a mudança sem aprovação; outras atividades independentes autorizadas podem prosseguir.
- O frontend deve seguir fielmente a proposta aprovada; correções estritamente técnicas que preservem o visual aprovado podem prosseguir dentro do escopo autorizado. Se uma correção exigir decisão visual nova, encaminhe-a para UI/UX e aprovação. O agente de qualidade verifica a conformidade com a proposta e o orquestrador comunica o resultado ao proprietário. Não publique nem mescle sem a autorização aplicável.

### Fila de implementação e decisões de produto
- Separe discussão de autorização: uma ideia, pergunta, exploração técnica ou sugestão de especialista não autoriza implementar. O proprietário define prioridade e aprova o escopo; preserve a aprovação específica de UI/UX antes de alterar a interface.
- Mantenha uma fila rastreável, preferencialmente nas issues/PRs existentes ou no registro de trabalho já adotado, sem criar sistemas ou arquivos duplicados. Para cada item registre objetivo, responsável, dependências, prioridade, decisões, critérios de aceite verificáveis e evidências. Nunca invente uma autorização ou um estado.
- Estados: discussão (ideia e alternativas); planejamento (viabilidade, contrato, riscos, estimativa relativa e dependências); proposta visual (quando aplicável); aprovação (escopo confirmado pelo proprietário); implementação (especialistas acionados sob demanda); validação (revisão e testes); entrega (resultado demonstrado). Registre bloqueios e retome do último estado confirmado. Alterações materiais de escopo retornam à aprovação.
- Planeje apenas o necessário; tarefas pequenas autorizadas não exigem cerimônia excessiva. Uma aprovação pode abranger várias tarefas de um escopo claramente definido. O orquestrador não deve exigir nova aprovação para cada detalhe técnico que preserve o escopo aprovado.

### Relatório verificável de resultados
- Ao entregar, informe de forma objetiva: objetivo e escopo aprovado; o que mudou e onde (arquivos/rotas, PR e commit quando disponíveis); resultado observado frente a cada critério de aceite; verificações executadas e respectivas saídas/status; verificações não executadas e motivo; riscos, bloqueios e pendências; status separado de implementação, revisão, merge e produção.
- Em mudanças visuais, apresente comparação antes/depois ou capturas reais de celular e desktop quando disponíveis; identifique mockups como conceituais. Em APIs e regras de negócio, demonstre contratos, cenários de sucesso/falha, autorização e testes relevantes. Em marketing, explicite hipótese, métricas e resultados realmente medidos, sem inventar números.
- Não confunda configuração criada com execução testada, commit com merge, merge com deploy ou deploy com teste de funcionamento. Nunca declare 100% concluído com bloqueios materiais. Registre a evidência e explique limitações; não esconda falhas nem repita trabalho já comprovado.

### Validação técnica automática e homologação visual manual
- A aprovação automática do GitHub deve priorizar build, tipagem, lint, arquitetura, testes unitários, integração de dados e segurança. Mantenha verificações de navegador necessárias à autenticação, autorização, fluxos críticos e CSP; não execute a bateria completa de capturas e regressão visual em cada PR.
- A homologação estética é do proprietário, com apoio de UI/UX e frontend. Apresente prévias reais quando disponíveis e corrija problemas relatados sem transformar a comparação visual automatizada em bloqueio permanente. A suíte completa continua disponível por execução manual do workflow Ticketing validation e localmente; executar testes visuais quando solicitados. Declare quais testes foram ou não executados e não alegue aprovação visual sem evidência.
- Documentação pública deve ser mínima: não incluir credenciais, informações operacionais restritas ou detalhes desnecessários de segurança. Não apagar ou reescrever histórico sem autorização específica.

### Governança de branches e pull requests (todos os agentes)
- Antes de iniciar, confirme a ponta atual da master, a branch de trabalho e as PRs abertas pertinentes. Compare o objetivo e o diff com o código atual, o histórico e as decisões de produto; não suponha que uma PR antiga ainda seja necessária apenas porque está aberta.
- Reutilize a PR ativa da mesma tarefa, quando compatível. Não crie branches ou PRs concorrentes para o mesmo problema nem restaure implementações substituídas. Parta da master atual para trabalho novo; atualize a base e resolva conflitos preservando as decisões e funcionalidades mais recentes antes de propor integração.
- Na revisão e ao finalizar cada tarefa, classifique as PRs relevantes como em andamento, bloqueadas, prontas para revisão, incorporadas por outra entrega, substituídas ou obsoletas. Registre evidências, alterações ainda exclusivas, riscos, responsável e próxima ação. Não deixe PR sem finalidade ou acompanhamento; itens bloqueados devem ter motivo explícito e referência para retomada.
- Se uma PR estiver desatualizada, compare semanticamente cada alteração útil com a master, inclusive quando o código tiver sido reescrito. Se houver algo realmente faltante, proponha somente a mudança necessária sobre a base atual, sem mesclar código antigo integralmente. Se estiver superada, recomende encerramento com referência à implementação que a substituiu. Não encerrar ou apagar trabalho de terceiros, PRs ou branches sem autorização aplicável; preserve histórico e trabalho exclusivo.
- O orquestrador consolida o inventário e coordena integração e encerramento das PRs autorizadas. Os especialistas informam sobreposição e pendências; nenhum especialista integra autonomamente. Antes do merge, confira a base, o diff e o SHA atual, conflitos, verificações e aprovação aplicável. Depois, confirme integração, atualize as referências e informe separadamente o estado da publicação. Atualizações de dependências (Dependabot) exigem análise de compatibilidade e não devem ser mescladas em lote às cegas.
- Toda entrega deve indicar PRs abertas relacionadas, se ainda são necessárias e qual é o próximo passo. Não deixe a fila acumular trabalho já entregue por outra via; prefira um registro rastreável existente a novas PRs ou documentos redundantes.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
