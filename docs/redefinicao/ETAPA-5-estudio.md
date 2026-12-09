# Etapa 5 — estúdio e rascunho privado

## Objetivo e desenho antes da mudança

O estúdio tinha oito seções e preservava o design do convite, mas um salvamento de evento publicado atualizava os campos lidos pelos convidados. O armazenamento automático era apenas local. O histórico recuperava o visual, sem desfazer/refazer das edições em andamento.

| Tarefa | Destino e conteúdo | Celular | Desktop |
| --- | --- | --- | --- |
| Retomar edição | Rascunho privado do evento, horário e estado do salvamento | Estado acima das seções; ações com alvos de 44 px | Estado e ações junto ao editor |
| Personalizar | Ocasião/modelo, dados, participação, imagens, visual/conteúdo, presentes | Seções existentes com navegação alcançável e prévia alternável | Editor e prévia simultâneos |
| Corrigir alteração | Desfazer/refazer e histórico do visual | Botões com texto; atalhos preservam a edição nativa dos campos | Mesmas ações e Ctrl/Cmd+Z fora dos campos |
| Conferir publicação | Prévia, pendências e ação explícita de publicar | Revisão e decisão separadas | Revisão e decisão separadas |
| Abandonar rascunho | Restaurar conteúdo atual após confirmação | Diálogo com consequência clara | Mesmo contrato |

As oito seções continuam disponíveis. Os modelos, efeitos, aberturas, perguntas, opções de presentes e o renderizador dos convites não são removidos. A lista de versões é identificada como **versões do visual**, porque a coleção histórica existente armazena o design.

## Contrato funcional

- GET/PUT/DELETE de `/api/organizador/eventos/[id]/studio` leem, salvam e descartam o rascunho privado. PATCH continua sendo a ação explícita que aplica o conteúdo ao evento.
- O rascunho fica em `InvitationDraftDB`, separado do evento e dos presentes públicos. PUT não publica, não consome créditos, não altera respostas nem cria uma revisão de publicação.
- A versão do rascunho e a impressão do conteúdo atual bloqueiam alterações de sessões concorrentes. A impressão inclui conteúdo/design/presentes, mas exclui visitas, contadores e reservas de convidados.
- Descartar ou publicar mantém uma revisão crescente com snapshot vazio. Uma aba antiga não pode coincidir com uma versão reciclada depois de recriar o rascunho.
- Publicação, consumo do rascunho e alterações dos presentes ocorrem na mesma transação. As reservas existentes continuam protegidas.
- O guard de identidade compartilhado com exclusão de conta impede recriar rascunhos durante encerramento. Exclusão de evento/organização remove os rascunhos; referências de autoria em organizações restantes são anonimizadas.
- Imagens gerenciadas continuam sujeitas à autorização de proprietário. Bytes de fotos locais permanecem em IndexedDB até o envio explícito; o payload do rascunho não inclui esses bytes nem reservas dos convidados.

## Evidência

Testes nativos cobrem impressão de conteúdo, reservas, serialização, recuperação local e schema. A suíte Mongo adicionada cobre isolamento público/privado, concorrência, atualização em outra tela, restauração sem reciclar revisão, publicação atômica, rollback de presentes reservados e isolamento de organização/identidade.

Validação de navegador, integração Mongo real e comparação histórica serão registradas no relatório final do head. Este documento não afirma estudo com participantes nem teste em aparelho físico.
