# Etapa 5 — experiência completa por área

## Base e escopo autorizado

Base: `8d75aadd2b17feb24df56c78601d3a5aa354ffda`, PR #47, com CI completo aprovado. A etapa 5 foi autorizada depois do relatório das etapas 0–4. Este trabalho expande os pilotos aprovados de admin e organizador, usando a fundação visual existente.

O documento mestre revisado, seções 2.1 e 9.1–9.6, rege o escopo. A aparência e as opções dos convites publicados, os links existentes, as permissões e as regras financeiras continuam sendo contratos de compatibilidade. A implantação e os provedores reais têm homologação própria.

## Famílias e resultado esperado

| Família | Organização e destino do conteúdo | Celular | Desktop |
| --- | --- | --- | --- |
| Admin | Pendências com ação e destino; listas operacionais com busca/filtros; receita em Financeiro, campanhas em Marketing, diagnóstico em Saúde, preferências em Configurações. | Resumo da pendência e ação identificável; detalhes em destino próprio; filtros preservados ao voltar. | Cabeçalho e ação principal; barra de filtros; tabela ou lista comparável; detalhes sem cartões aninhados. |
| Organizador | Próximos eventos e rascunhos; hub com próximo passo e checklist; convidados, confirmações, presentes, comunicação, recebimentos e assinatura em seus contextos. | Estado e próximo passo primeiro; detalhes em seções curtas; ações secundárias acessíveis. | Resumo essencial; conteúdo por tarefa; listas com filtros e retorno ao evento. |
| Estúdio | Modelo, aparência, efeitos, conteúdo, imagem, perguntas, presentes e prévia; rascunho separado antes de autosave de publicação existente; histórico e desfazer/refazer. | Seletor de seção, formulário de uma coluna e prévia alternável. | Navegação de seções, edição e prévia ao vivo; estado de salvamento próximo da ação de publicar. |
| Convidado | Próximos eventos, pendências, convites, ingressos, notificações, conta e sessões. | Próximo evento e ingresso fácil de abrir; status do pagamento claro. | Agrupamento por evento/data, filtros e ações de contexto. |
| Compra e portaria | Caminho único para inscrições gratuitas/pagas/mistas; retomada de pagamento; resultado inequívoco de leitura e alternativa autorizada. | Resumo de compra e ação principal; operação de entrada com resposta grande e legível. | Resumo e detalhes alinhados; busca assistida, resultados e dados essenciais. |
| Público e ajuda | Resposta ao convite com estados claros, acessibilidade e navegação consistente, preservando a ilha visual personalizada. | Leitura linear e foco visível; erros junto da ação correspondente. | Mesma hierarquia, largura de leitura controlada e links previsíveis. |

## Sequência de implementação e revisão

1. Conferir o código de cada família e registrar o mapa de páginas, comportamento existente e complemento necessário antes de editar.
2. Implementar admin e organizador em frentes independentes; estúdio e convidado/ingressos possuem contratos e testes próprios.
3. Manter mudanças de domínio (rascunho persistente, lista de espera/oferta, execução de filas) em commits e PRs separados das reorganizações visuais.
4. Integrar somente commits revisados, atualizar inventários e executar os gates no mesmo head publicado.

O inventário de aceitação deve indicar cada rota, responsável, ação principal, destinos de conteúdo e evidência. Uma rota não é considerada revisada apenas por herdar o novo layout.

## Critérios de aceite

- Capturas de celular/desktop, claro/escuro, e fluxos Playwright com axe para as famílias alteradas.
- Testes de comportamento para filtros/retorno, rascunho versus publicado, recuperação de erro, autorização e decisões financeiras afetadas.
- TypeScript, lint, inventário/OpenAPI, fronteiras, controles compartilhados, testes nativos, MongoDB real descartável, ambos os builds e CSP aprovados.
- Os 70 convites históricos permanecem pixel a pixel iguais; não alterar a referência, máscaras ou tolerâncias.
- Segurança e CodeQL aprovados no head final; nenhum teste pulado ou falha convertida em aprovação.
- Validar tarefas com pessoas dos perfis correspondentes quando disponíveis. Revisão interna e automação serão identificadas como tais, sem alegar pesquisa com participantes ou teste de hardware que não ocorreu.

## Limite com a etapa 6

A etapa 5 organiza e completa jornadas. Metas de desempenho em rede real, carga representativa, observabilidade operacional, validação ampliada com leitores de tela e homologação da PWA/portaria pertencem à etapa 6. O planejamento de filas e sua configuração segura permanece documentado, sem ativar produção.

## Estado

As frentes estão reunidas em `ETAPA-5-relatorio.md`, com decisões, contratos, mapas e evidências por família. A aprovação do SHA publicado é registrada na validação do PR de integração, depois dos gates completos.
