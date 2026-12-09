# Central de notificações

A central reúne as atualizações do ConvitePlus em uma experiência comum para administrador, organizador e convidado. O sino abre um painel lateral; as páginas dedicadas oferecem pesquisa, filtros, detalhes e preferências persistentes.

## Experiência e acesso

| Perfil | Página | Conteúdo autorizado |
|---|---|---|
| Administrador | `/admin/notificacoes` | Pedidos e alterações de eventos legados, sem organização; conversas do suporte administrativo |
| Organizador | `/organizador/notificacoes` | Pedidos e atividade dos eventos da organização ativa, pagamentos de assinatura no ambiente financeiro ativo e respostas aos próprios chamados |
| Convidado | `/convidado/notificacoes` | Respostas aos próprios pedidos, registros da própria participação e respostas aos próprios chamados |

As três páginas aceitam `?preferencias=1` para abrir diretamente as preferências, inclusive a partir de um resumo por e-mail. Os links anteriores de categoria e leitura continuam aceitos nas páginas que já os ofereciam.

O painel usa os tokens de aparência do aplicativo, com temas claro e escuro. No desktop, lista e detalhe podem aparecer lado a lado; em telas menores, o detalhe ocupa a área da lista e oferece retorno explícito. O sino abre um painel lateral no desktop e um modal centralizado em telas de até 767 px, com margens seguras, altura limitada à janela visível e rolagem interna. O cabeçalho e o rodapé permanecem acessíveis. Áreas roláveis, estados vazios, tentativa novamente e indicação de carregamento fazem parte do componente compartilhado.

### Encontrar uma atualização

- **Todas**, **Não lidas**, **Importantes** e **Arquivadas** selecionam a situação desejada.
- **Tudo**, **Solicitações**, **Atividade**, **Financeiro** e **Suporte** selecionam a categoria.
- A busca consulta o conjunto autorizado no servidor, incluindo itens além da página atual. Caracteres como `[` e `*` são tratados como texto.
- A ordenação é decrescente por ocorrência, com desempate pelo identificador. A página padrão contém 20 itens; a API aceita até 50.
- Os contadores representam o conjunto completo da conta, independentemente da pesquisa ou categoria. O total de itens acima da lista representa o resultado dos filtros atuais.
- Atividades do mesmo evento e dia podem ser agrupadas. O agrupamento afeta somente a apresentação dos itens da página atual e pode ser desativado nas preferências.

As datas da interface usam `America/Sao_Paulo`. A zona do horário silencioso é uma preferência separada, pois determina quando os avisos externos podem ser enviados.

### Leitura e arquivo

Abrir o sino ou carregar uma página não marca o histórico inteiro como lido. Abrir um detalhe marca apenas aquela ocorrência; **Marcar página como lida** afeta os itens elegíveis da página visível. Um pedido ainda pendente do próprio convidado é informativo e não acrescenta uma resposta não lida.

**Marcar como não lida**, **Arquivar**, **Restaurar** e o comando **Desfazer** após arquivar persistem no servidor. Arquivar não apaga a origem da notificação. Pedidos pendentes podem ser aprovados ou recusados por quem já possui essa permissão; a recusa usa a confirmação acessível do aplicativo.

Cada ocorrência tem identidade `origem:documento:instante`. Uma nova resposta de suporte ou participação recebe outra identidade e não herda a leitura ou o arquivamento da ocorrência anterior. Um comando vindo de uma aba antiga recebe `404` se sua ocorrência já foi substituída. Os recibos de leitura não alteram o instante da ocorrência.

### Preferências

**Preferências de notificações** abre o diálogo **Do seu jeito**, com quatro grupos:

| Grupo | Comportamento |
|---|---|
| Onde receber | Notificações nos dispositivos cadastrados e resumo por e-mail, inicialmente desativados |
| O que receber | Categorias dos avisos externos; o histórico completo permanece disponível na central |
| Seu tempo | Horário silencioso com início, fim e zona IANA; permite períodos que atravessam a meia-noite |
| Na sua central | Agrupar atividades do evento |

Os dados pertencem à conta e ao perfil ativo; no organizador, incluem a organização ativa. Salvar persiste as escolhas para o próximo acesso. Mensagens de acesso, segurança e outras confirmações essenciais continuam seguindo as regras dos respectivos serviços.

O botão **Ativar neste dispositivo** inicia a permissão do navegador por uma ação explícita. O aplicativo confirma o cadastro somente depois da inscrição no navegador e no servidor. Ausência de suporte do navegador, configuração de envio indisponível e permissão negada são apresentados na interface. Desativar o dispositivo remove apenas uma inscrição pertencente à conta atual. As condições de implantação, configuração VAPID, SMTP, recuperação periódica e limites de envio estão em [Entrega de notificações](notification-delivery.md).

## Contrato HTTP

Todas as operações abaixo exigem `?role=admin|organizer|guest` e a sessão correspondente. O valor de `role` seleciona uma sessão já validada; ele não concede autorização. Mutações exigem JSON estrito, limites de corpo e origem válida. Respostas privadas usam `Cache-Control: private, no-store`, identificador de requisição e `nosniff`.

| Método e rota | Entrada / resultado |
|---|---|
| `GET /api/notification-center` | `category`, `filter`, `q`, `page`, `pageSize`; retorna `items`, `pagination`, `counts`, `serverTime` |
| `PATCH /api/notification-center` | `{ role, action, ids }`, com `read`, `unread`, `archive` ou `restore`; de 1 a 100 IDs; retorna `{ updated }` |
| `GET /api/notification-center/preferences` | Preferências atuais e disponibilidade dos canais |
| `PATCH /api/notification-center/preferences` | Objeto completo de preferências, sem `role` no corpo; retorna preferências salvas e disponibilidade |
| `GET /api/notification-center/push` | Disponibilidade, chave pública quando preparada e quantidade de dispositivos da conta |
| `POST /api/notification-center/push` | `{ action: "prepare" }` prepara a chave; `{ subscription, deviceName? }` cadastra a inscrição autorizada |
| `DELETE /api/notification-center/push` | `{ endpoint }`; retorna se a inscrição foi removida e o estado atualizado |

O filtro de ocorrência verifica novamente a propriedade antes de persistir alterações. Uma lista mista com IDs alheios ou expirados é recusada integralmente antes de escrever estados. Os estados usam uma chave por destinatário. As mutações novas e o adaptador legado do organizador preservam leituras individuais entre membros da mesma organização.

O OpenAPI é gerado a partir das rotas e validadores de produção. Os cookies alternativos dos três perfis são explícitos nos endpoints da central. Schemas documentam campos obrigatórios, opções, limites e rejeição de propriedades extras; validações que dependem de código, como zonas horárias e endpoints de push autorizados, permanecem identificadas em `x-runtime-validation`.

## Persistência e compatibilidade

`NotificationStateDB` armazena sobreposições de leitura/arquivo. `NotificationPreferenceDB` armazena escolhas de apresentação e entrega. Inscrições, configuração de push e recibos de envio possuem modelos separados, descritos no guia de entrega.

A consulta unifica as fontes existentes: pedidos de participação, alterações RSVP, respostas pessoais RSVP, lançamentos de assinatura e chamados de suporte. O filtro de propriedade é aplicado em cada fonte antes da combinação, pesquisa e paginação. Eventos de organizações alheias não entram na consulta do organizador; conversas de outro solicitante não são liberadas por compartilhar a mesma organização.

Os adaptadores anteriores continuam disponíveis onde há consumidores legados. Leituras e descartes anteriores preservam os timestamps das ocorrências. O histórico de e-mails administrativos continua acessível por seu link específico na central.

## Verificação

Os testes exercitam comportamentos observáveis e módulos de produção. Substituições em testes unitários ficam nas dependências de entrada/saída; a integração Mongo executa o pipeline real e as gravações reais em banco descartável.

| Suíte | Riscos cobertos |
|---|---|
| `tests/notification-center-contract.test.mjs` | GET/HEAD sem escrita, autenticação antes de ler o corpo, CSRF, limites, schemas, rate limit e recibo que preserva a ocorrência |
| `tests/api-inventory.test.mjs` | Todas as rotas e métodos descobertos possuem contrato; métodos exatos da central e sessões documentadas |
| `tests/api-request-schemas.test.mjs` | Schemas completos das operações JSON, regex importada sem executar módulos, preferências estritas e alternativas do push |
| `tests/integration/notification-center.mongo.mjs` | Isolamento entre organizações/contas/membros, fontes, ambientes financeiros, pesquisa além da página, arquivo/leitura persistentes e novas ocorrências |
| `tests/browser/notification-center.spec.ts` | HTTP real, três perfis, temas claro/escuro, Axe, screenshots, foco do painel, ações individuais, preferências persistentes e recuperação de erro |

Execução de contratos e verificações estáticas:

```sh
npm ci
npm test
npm run typecheck
npm run lint
node scripts/audit-api-routes.mjs
```

Depois de modificar contratos, `node scripts/audit-api-routes.mjs --write` atualiza as partes versionadas do OpenAPI. O comando sem `--write` verifica igualdade com o código e falha diante de omissões ou documentação desatualizada.

A integração requer o replica set local e descartável usado pelo workflow:

```sh
TICKETING_CI_MONGO_URI='mongodb://127.0.0.1:27017/?replicaSet=rs0&directConnection=true' node --test tests/integration/notification-center.mongo.mjs
```

Para a suíte de navegador, seguir o ambiente e os seeds de `.github/workflows/ticketing-validation.yml`, executar o build de produção e então:

```sh
npx playwright test tests/browser/notification-center.spec.ts
```

A fixture recusa bancos remotos e exige `TICKETING_ISOLATED_TEST_DATABASE=true`, host `127.0.0.1:27017` e banco `conviteplus_ci_browser`. Cria contas e notificações sintéticas, mantém canais de entrega desativados e remove seus registros ao terminar. As capturas anexadas ao relatório documentam os temas nos projetos desktop e WebKit móvel. A existência dos testes ou sua listagem não substitui a execução da suíte com Mongo e navegadores disponíveis.

## Roteiro de revisão visual

1. Acessar a central em cada perfil e alternar os temas claro/escuro.
2. Abrir e fechar o sino por teclado; verificar retorno do foco e contagem de não lidas inalterada.
3. Buscar um evento antigo, filtrar a categoria e percorrer páginas.
4. Abrir um detalhe; verificar que somente a ocorrência escolhida foi lida. Arquivar, consultar o arquivo e restaurar.
5. Salvar agrupamento, categoria e horário silencioso; recarregar e reabrir as preferências.
6. Repetir em viewport móvel, conferindo rolagem, detalhe e retorno à lista.
7. Em ambiente de teste de entrega configurado, validar o opt-in real no dispositivo e a desativação usando o guia de entrega.
