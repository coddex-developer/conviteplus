# ADR 0002 — Limite de componentes e exceções de compatibilidade

Decisão técnica da etapa 2: componentes novos têm limite de 400 linhas. Os 13 arquivos existentes abaixo são exceções nominais, com teto igual ao tamanho conferido na base. O auditor bloqueia arquivo novo acima do limite e crescimento de qualquer exceção. Não há exceção por diretório, expressão regular ou supressão genérica. Os arquivos menores que 400 linhas deixam de precisar da exceção; removê-la é parte da extração correspondente.

A regra de saída permite exceção justificada por ADR. A separação entre domínio, servidor e apresentação está aplicada ao hub novo e ao ESLint. Dividir JSX apenas por contagem nesta entrega moveria os mesmos acoplamentos sem reduzi-los e ampliaria o risco de alterar contratos de convites publicados, pagamentos e edição transacional. A exceção é de tamanho, nunca de autorização, testes, validação, CSRF ou sanitização.

| Arquivo | Teto | Acoplamento preservado e condição para futura extração |
|---|---:|---|
| `components/invitation-view.tsx` | 704 | Composição dos modelos publicados, abertura e resposta. Extração exige equivalência das capturas, abertura/reduced motion e RSVP; modificar a árvore ou ordem das classes pode alterar convites históricos. |
| `components/organizer/invitation-studio.tsx` | 1352 | Rascunho versionado, salvamento, imagens locais, presentes e prévia no mesmo fluxo. Separar por etapa somente mantendo a revisão otimista e recuperação do rascunho em testes de interrupção. |
| `components/dashboard/guest-list.tsx` | 596 | Presença, acompanhantes, limites e paginação. Extração precisa manter identidade da linha, seleção e payloads entre operações concorrentes. |
| `components/dashboard/admin-email-settings-client.tsx` | 429 | Formulário de credenciais mascaradas, teste de conexão e estado de salvamento. Separar apresentação sem copiar segredo, reenviar máscara ou perder confirmação de substituição. |
| `components/dashboard/event-form-dialog.tsx` | 761 | Valores iniciais, cronograma, upload e salvar/cancelar. Extração depende de caracterização de rascunho restaurado e fechamento do diálogo sem persistência involuntária. |
| `components/dashboard/mercado-pago-settings.tsx` | 417 | Modo teste/produção, credenciais e validação. Manter substituição de segredo e contexto do modo na mesma unidade até extrair um estado de formulário tipado com testes de troca de modo. |
| `components/dashboard/event-broadcast-client.tsx` | 919 | Seleção de público, composição, prévia e confirmação de envio. A extração deve preservar destinatários, canais e idempotência; nenhuma entrega real é usada para testar refatoração. |
| `components/dashboard/admin-notification-bell.tsx` | 476 | Polling, paginação, leitura e navegação compartilhando identidade da notificação. Separar somente com teste de unmount/reconexão e leitura idempotente. |
| `components/dashboard/event-detail-client.tsx` | 652 | Permissões, publicação, créditos e visão de presença. O piloto visual permanece em PR próprio; uma extração futura deve preservar suas ações e os estados de cobertura financeira. |
| `components/dashboard/event-templates-client.tsx` | 611 | Modelo, variáveis, prévia e persistência por evento. Extrair editor sem mudar interpolação, sanitização ou conteúdo antigo. |
| `components/guest/guest-event-details-client.tsx` | 578 | Decisões RSVP, acompanhantes, presentes e participação. Extrair comandos somente mantendo o estado confirmado pelo servidor e recuperação de falha. |
| `components/guest/guest-dashboard-client.tsx` | 542 | Eventos, convites e notificações paginadas com contexto de conta. A extração deve preservar cursor, logout e prevenção de respostas antigas após mudança de identidade. |
| `app/admin/(authenticated)/dashboard-client.tsx` | 471 | Filtros financeiros e agregações expostos ao admin. O piloto da visão geral tem PR próprio; separar o relatório depois da composição de branches para não duplicar contagens ou perder reconciliação. |

## Verificação e manutenção

`node scripts/audit-component-size.mjs` usa arquivos TSX reais de `app`, `components`, `features` e `shared`, exclui dependências e rejeita links simbólicos na árvore analisada. O JSON ao lado contém os tetos usados pelo gate. O teste cobre exceção nominal, componente novo, crescimento, linhas finais e caminhos normalizados; o CI executa também TypeScript, ESLint de fronteiras e a matriz de navegação autenticada.

Qualquer extração posterior deverá reduzir o teto do arquivo de origem e manter componentes extraídos abaixo do limite. Um aumento de teto requer alteração explícita deste ADR e da caracterização correspondente; não é liberado automaticamente pelo auditor. A integração com alterações já revisadas pode reduzir os tetos. Esta decisão não altera URLs, estado de domínio, banco ou comportamento público.
