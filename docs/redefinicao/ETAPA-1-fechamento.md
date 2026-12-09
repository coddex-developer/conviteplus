# Etapa 1 — controles compartilhados, tema e CSS modular

## Implementação

A migração substitui 318 controles JSX em 85 arquivos de aplicação por primitivas em `components/ui`. Botões, campos, áreas de texto, seletores e uploads compartilham foco visível, estado desativado/inválido e tokens. A composição existente das telas e seus contratos de API permanecem nos componentes de domínio. A substituição dos controles não equivale a um redesenho de todas as páginas, previsto na etapa de interfaces.

`ControlButton` e campos de texto usam Base UI; o botão preserva o comportamento de submissão padrão do HTML. O seletor usa o popup/listbox de Base UI, teclado, opções desativadas e portal no escopo correto; um select visualmente oculto mantém `name`, `form`, `required`, referência, evento de mudança, validação, reset e serialização via FormData, sem duplicar campos. Checkbox/radio preservam grupos e eventos nativos dentro da primitiva, com apresentação compartilhada. Uploads expõem um acionador personalizado; os inputs ocultos já usados por crop/preview mantêm suas referências e fluxo de seleção.

O inventário AST agora conta também botões e inputs ocultos. A regra ESLint e o comando de inventário falham diante de qualquer `<button>`, `<input>`, `<select>` ou `<textarea>` fora de `components/ui`, além de alertas/calendários/horários nativos. `docs/audit/form-controls.json` é uma medição reproduzível, por arquivo e linha; as contagens são ocorrências de código, não número de telas.

### Superfícies, cores e ícones da integração

Os 48 usos diretos de `premium-page`/`premium-surface` em 33 arquivos passaram para `AppPage` e `AppSurface`. O contrato tipado `as` conserva main, section, article, aside, div, form e dl, inclusive nomes acessíveis, refs, atributos e handlers de formulário. As classes de compatibilidade ficam somente dentro das primitivas para manter a geometria do CSS preservado. Os seletores históricos permanecem no arquivo congelado; isso não representa uso dessas classes diretamente pelas telas. O enum de efeito de convite `premium-confetti` permanece intacto.

Os estados de sucesso, aviso, erro, informação e marca agora usam tokens semânticos. Gráficos e ilustrações também recebem variáveis do tema. Impressão, a marca WhatsApp e as aparências fixas de ingresso têm tokens próprios, independentes da preferência claro/escuro; o recorte de imagens continua codificando fundo branco no arquivo. O gate ESLint bloqueia paletas numéricas Tailwind, hex literais de UI e as antigas classes de superfície, inclusive em condicionais e template strings. As exceções são explícitas: renderizadores congelados de convite, cores oficiais do símbolo Google, o exemplo editável de cor, o fixture de RSVP e o branco do canvas de recorte. Os testes demonstram que o mesmo hex, fora de seu atributo/uso permitido, é rejeitado.

`button-legacy` e `dialog-legacy` foram removidos após confirmar ausência de consumidores. A aplicação usa Lucide para diálogos e notificações. Os seis desenhos originais de ícones de convite foram conservados em uma primitiva interna, com licença MIT, e comparados ao markup SVG original completo. Os pacotes Hugeicons foram removidos do manifesto e do lockfile. A preservação não acrescenta wrappers DOM ao convite.

### Preservação dos convites

Os controles de `invitation-view`, `invitation-opening`, contadores de acompanhantes e campos Pix da lista de presentes usam adaptadores DOM congelados. Eles não acrescentam classes, atributos, wrappers DOM, tokens ou eventos. Isso preserva a exceção explícita do escopo de convite. O contexto de tema é interrompido nos portais do convite; suas cores de personalização continuam a definir a apresentação. Nenhum modelo salvo, cor, posição de imagem, formato ou regra de RSVP foi migrado.

## Tema compartilhado

Administrador, organizador e convidado autenticados usam o mesmo conjunto de tokens da fundação. A preferência claro/escuro/sistema é lida no servidor do cookie validado `cp_app_theme`, antes de renderizar o conteúdo, e persiste por um ano em `Path=/`, SameSite=Lax e Secure sob HTTPS. Sistema é resolvido por media query, sem script que altere html/body depois da hidratação.

Cada painel oferece o seletor de aparência; diálogos, confirmações, select e notificações mantêm o tema da aplicação. Portais recebem tokens pelo contexto React, sem remapear o documento inteiro. A preferência não recolore o convite publicado ou sua prévia. O catálogo mantém sua preferência independente `cp_ui_catalog_theme`, para inspecionar as duas paletas sem mudar a escolha do usuário.

## CSS

`app/globals.css` tornou-se um ponto de entrada com oito imports ordenados: base legada, tokens, convite/layout, compatibilidade do app, studio, interações do convite, ingressos e rich text. A concatenação dos módulos reproduz, byte a byte, o arquivo anterior do commit f4f6ab4f68dc909d0ef550971c27aa178b2714ea. O manifesto `docs/audit/css-modules-preservation.json` fixa a ordem e o SHA-256; o teste recusa reordenação ou alteração involuntária. Os estilos novos das primitivas e do tema ficam junto aos componentes que os usam. A extração não remove fontes ou regras necessárias aos convites existentes.

A auditoria de CSS segue imports relativos locais presentes no inventário seguro, sem percorrer links simbólicos, arquivos externos, pacotes ou diretórios gerados. Importações duplicadas e ciclos não duplicam as contagens. O schema 2 registra tamanho do ponto de entrada, total físico, fontes e caminho/linha dos blocos escuros. Na extração, são 9 linhas de entrada + 2.936 linhas preservadas; `appTokens` e `shadcn` continuam verdadeiros. Cinco testes cobrem o formato monolítico, o formato dividido e os limites de leitura.

## Verificação

Gates locais: typecheck com geração de tipos Next, ESLint completo de app/components (zero erros), inventário AST (zero controles crus fora de UI, zero alertas ou tipos nativos de data/hora), hash do CSS original. Vitest nativo executado em runtime isolado: 17/17 testes aprovados em seis arquivos. Chromium 158 local validou os seis cenários do catálogo e oito cenários de controles/tema em desktop e mobile; não substitui a referência visual do Chromium 159 nem o WebKit executados no CI.

O workflow `Phase 1 design foundation` executa lint, testes unitários de contraste/formatadores/calendário/horário/inventário/preservação CSS, typecheck, build de produção e Playwright em Chromium e WebKit. A suíte adicional testa submissão real de FormData, botão submit padrão, required, opções disabled, teclado, estado controlado, reset, escolha de arquivo, persistência SSR de tema, portais, paleta protegida e axe em claro/escuro. O piloto autenticado mantém o teste de PATCH real em Mongo descartável. A suíte visual estrita integrada mantém referências imutáveis e tolerância zero; o hash de CSS complementa, sem substituir, essa verificação de pixels.

O ajuste do teste de sheet mede a borda do conteúdo do documento quando `scrollbar-gutter: stable` reserva espaço. Não foi removido o gutter global nem afrouxada a tolerância geométrica.

O head `81c82077905c94a0def570393a57c589610bc148` da PR 40 passou nos [24 testes Chromium/WebKit e demais gates do PR](https://github.com/coddex-developer/conviteplus/actions/runs/48158059038), também aprovados no [workflow push](https://github.com/coddex-developer/conviteplus/actions/runs/48158043993). O caso de teclado espera a transferência real de foco do popup antes da próxima tecla; não usa sleep nem reduz expectativas. A PR foi marcada pronta para revisão.

Na integração, `app-shell.spec.ts` acrescenta sete casos por navegador: controles dos três perfis, Ctrl/Cmd+K, lista de resultados e Enter com navegação real, foco e Escape do drawer móvel, perfil, notificações, preferência de tema, axe claro/escuro e restrição de recebimentos para manager. A execução completa pertence ao workflow integrado com Mongo descartável. Os gates de cores, SVG preservado e superfícies são testes nativos adicionais, distintos da suíte de 17 testes da PR isolada.

## Revisão e reversão

Entrega em branch/PR dependente, sem merge para master ou deploy. Não há migração de dados. Reverter o commit restaura controles, composição de CSS e tema anteriores. A remoção do cookie de preferência é opcional; valores desconhecidos sempre viram `system`.

### Correção verificada do reset de formulário

O ensaio real de FormData identificou um descompasso após reset: o select controlado ainda exibia o valor atual, mas o proxy nativo voltava à opção inicial. Agora os defaults das options acompanham o valor controlado; no modo não controlado, preservam o default original, inclusive quando ele não é a primeira opção. A suíte verifica o valor exibido e o valor efetivamente serializado. Opções disabled podem receber foco conforme a navegação do Base UI, mas Enter não as seleciona; o teste também navega até a próxima opção válida pelo teclado.

O fixture de aparência recebeu o mesmo canvas de uma área autenticada e uma cor explícita de RSVP, exigida pelo componente protegido. O gate axe continua sem exclusões ou tolerâncias novas. A mensagem de validação está ligada ao campo por aria-describedby, e seu teste usa o escopo do formulário para não confundir o anunciador de navegação do Next.
