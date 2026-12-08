# Etapa 1 — controles compartilhados, tema e CSS modular

## Implementação

A migração substitui 318 controles JSX em 85 arquivos de aplicação por primitivas em `components/ui`. Botões, campos, áreas de texto, seletores e uploads compartilham foco visível, estado desativado/inválido e tokens. A composição existente das telas e seus contratos de API permanecem nos componentes de domínio. A substituição dos controles não equivale a um redesenho de todas as páginas, previsto na etapa de interfaces.

`ControlButton` e campos de texto usam Base UI; o botão preserva o comportamento de submissão padrão do HTML. O seletor usa o popup/listbox de Base UI, teclado, opções desativadas e portal no escopo correto; um select visualmente oculto mantém `name`, `form`, `required`, referência, evento de mudança, validação, reset e serialização via FormData, sem duplicar campos. Checkbox/radio preservam grupos e eventos nativos dentro da primitiva, com apresentação compartilhada. Uploads expõem um acionador personalizado; os inputs ocultos já usados por crop/preview mantêm suas referências e fluxo de seleção.

O inventário AST agora conta também botões e inputs ocultos. A regra ESLint e o comando de inventário falham diante de qualquer `<button>`, `<input>`, `<select>` ou `<textarea>` fora de `components/ui`, além de alertas/calendários/horários nativos. `docs/audit/form-controls.json` é uma medição reproduzível, por arquivo e linha; as contagens são ocorrências de código, não número de telas.

### Preservação dos convites

Os controles de `invitation-view`, `invitation-opening`, contadores de acompanhantes e campos Pix da lista de presentes usam adaptadores DOM congelados. Eles não acrescentam classes, atributos, wrappers DOM, tokens ou eventos. Isso preserva a exceção explícita do escopo de convite. O contexto de tema é interrompido nos portais do convite; suas cores de personalização continuam a definir a apresentação. Nenhum modelo salvo, cor, posição de imagem, formato ou regra de RSVP foi migrado.

## Tema compartilhado

Administrador, organizador e convidado autenticados usam o mesmo conjunto de tokens da fundação. A preferência claro/escuro/sistema é lida no servidor do cookie validado `cp_app_theme`, antes de renderizar o conteúdo, e persiste por um ano em `Path=/`, SameSite=Lax e Secure sob HTTPS. Sistema é resolvido por media query, sem script que altere html/body depois da hidratação.

Cada painel oferece o seletor de aparência; diálogos, confirmações, select e notificações mantêm o tema da aplicação. Portais recebem tokens pelo contexto React, sem remapear o documento inteiro. A preferência não recolore o convite publicado ou sua prévia. O catálogo mantém sua preferência independente `cp_ui_catalog_theme`, para inspecionar as duas paletas sem mudar a escolha do usuário.

## CSS

`app/globals.css` tornou-se um ponto de entrada com oito imports ordenados: base legada, tokens, convite/layout, compatibilidade do app, studio, interações do convite, ingressos e rich text. A concatenação dos módulos reproduz, byte a byte, o arquivo anterior do commit f4f6ab4f68dc909d0ef550971c27aa178b2714ea. O manifesto `docs/audit/css-modules-preservation.json` fixa a ordem e o SHA-256; o teste recusa reordenação ou alteração involuntária. Os estilos novos das primitivas e do tema ficam junto aos componentes que os usam. A extração não remove fontes ou regras necessárias aos convites existentes.

## Verificação

Gates locais: typecheck com geração de tipos Next, ESLint completo de app/components (zero erros), inventário AST (zero controles crus fora de UI, zero alertas ou tipos nativos de data/hora), hash do CSS original. Vitest nativo executado em runtime isolado: 17/17 testes aprovados em seis arquivos. Chromium 158 local validou os seis cenários do catálogo e oito cenários de controles/tema em desktop e mobile; não substitui a referência visual do Chromium 159 nem o WebKit executados no CI.

O workflow `Phase 1 design foundation` executa lint, testes unitários de contraste/formatadores/calendário/horário/inventário/preservação CSS, typecheck, build de produção e Playwright em Chromium e WebKit. A suíte adicional testa submissão real de FormData, botão submit padrão, required, opções disabled, teclado, estado controlado, reset, escolha de arquivo, persistência SSR de tema, portais, paleta protegida e axe em claro/escuro. O piloto autenticado mantém o teste de PATCH real em Mongo descartável. A suíte visual estrita integrada mantém referências imutáveis e tolerância zero; o hash de CSS complementa, sem substituir, essa verificação de pixels.

O ajuste do teste de sheet mede a borda do conteúdo do documento quando `scrollbar-gutter: stable` reserva espaço. Não foi removido o gutter global nem afrouxada a tolerância geométrica.

## Revisão e reversão

Entrega em branch/PR dependente, sem merge para master ou deploy. Não há migração de dados. Reverter o commit restaura controles, composição de CSS e tema anteriores. A remoção do cookie de preferência é opcional; valores desconhecidos sempre viram `system`.

### Correção verificada do reset de formulário

O ensaio real de FormData identificou um descompasso após reset: o select controlado ainda exibia o valor atual, mas o proxy nativo voltava à opção inicial. Agora os defaults das options acompanham o valor controlado; no modo não controlado, preservam o default original, inclusive quando ele não é a primeira opção. A suíte verifica o valor exibido e o valor efetivamente serializado. Opções disabled podem receber foco conforme a navegação do Base UI, mas Enter não as seleciona; o teste também navega até a próxima opção válida pelo teclado.

O fixture de aparência recebeu o mesmo canvas de uma área autenticada e uma cor explícita de RSVP, exigida pelo componente protegido. O gate axe continua sem exclusões ou tolerâncias novas. A mensagem de validação está ligada ao campo por aria-describedby, e seu teste usa o escopo do formulário para não confundir o anunciador de navegação do Next.
