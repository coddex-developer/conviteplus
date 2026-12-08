# Integração das etapas 0–4

Esta branch reúne a auditoria e a preservação visual da etapa 0, a fundação de UI da etapa 1, os pilotos de evento e administração, o hub e as fronteiras da etapa 2, os contratos HTTP da etapa 3 e a segurança da etapa 4. Os PRs individuais continuam disponíveis para revisão; a integração não faz merge em `master`, deploy nem migração de dados de produção.

## Contratos resolvidos na composição

- As 51 suítes unitárias executam nativamente no Vitest. Não há import de `node:test`, avaliação de fonte com `Function` nem transpile manual nos arquivos unitários. Os doubles substituem os limites de IO; os handlers e os contratos de produção são importados pelo runner. MongoDB e Playwright mantêm seus runners próprios.
- Os controles novos de MFA e privacidade usam as primitivas compartilhadas. A portaria preserva a origem manual de leitura e a validade das autorizações. A tela da conta conserva o fluxo de exclusão protegido da etapa 4.
- Os gates de controles abrangem `app`, `components`, `features` e `shared`; somente as primitivas de `components/ui` podem declarar controles HTML diretamente. Os adaptadores de convites preservam exatamente seu DOM.
- O hub usa CSS Modules processados pelo Next. O loader de Tailwind processa somente CSS global; não transforma exports dos módulos de estilo em assets sem classes.
- O teto dos 13 componentes legados permanece inalterado. Os resumos de presença e de convites recebidos foram extraídos como apresentações puras, mantendo dados, textos e classes, para integrar os pilotos sem ampliar os componentes existentes. Novos componentes continuam limitados a 400 linhas.
- As fixtures de admin e convidado compartilham os mesmos IDs e sessões sintéticas da matriz de segurança. A sessão administrativa tem versão HMAC das credenciais, versão de MFA e autenticação recente. Sessões antigas e restauração de checkout continuam cobertas pelos casos negativos de privacidade.
- O teste de perfil com PATCH real e os testes de tema, portais, formulários, confirmação e upload estão habilitados na execução conjunta de preview.

## Evidência anterior à CI conjunta

O checkpoint local de integração passou 271 testes unitários em 51 arquivos, typecheck com geração de rotas, ESLint sem erros, auditor de fronteiras, orçamento dos 309 arquivos TSX e inventário sem controles HTML fora das primitivas. A consistência de `package-lock.json` com os pins da etapa 4 e Vitest foi verificada por `npm ci --ignore-scripts --dry-run` em diretório isolado.

O MongoDB 7.0.28 local foi tentado uma vez com dbpath novo e bind em loopback; o ambiente negou uma operação de abertura durante a inicialização (`open: Operation not permitted`, saída 100). Nenhuma suíte Mongo foi declarada aprovada com base nessa tentativa. O workflow usa um replica set MongoDB 7 descartável em Docker e executa todas as suítes de integração contra ele.

## Preservação verificável dos convites

A referência anterior à refatoração é o arquivo `conviteplus-visual-reference-2781c3f.zip`, preservado na tag `audit-visual-reference-2781c3f`. Seu SHA-256 é `2408d74e4a206bc866d04d2917abdefcd577ea69c1552b7c7daf1d9323df2167`. O replay do código original reproduziu as 70 capturas exatamente; o relatório detalhado está em `docs/audit/visual-original-replay.json`.

A captura usa o protocolo original do WebKit e aguarda a decodificação do logo somente no Chromium, onde foi comprovada uma corrida de carregamento. A comparação decodifica RGBA e exige igualdade de dimensões e de todos os pixels, além do conjunto exato de arquivos. Não há máscara, tolerância, rebaseline automático ou substituição da referência histórica. O hash de concatenação do CSS modular é uma verificação adicional.

Os 11 jobs da matriz completa encerraram 3.828 cenários e 10.208 capturas, sem cenário ausente nem erro reportado. O manifesto `docs/audit/matrix-closure.json` registra a origem de cada contagem. A inspeção visual foi feita por amostra representativa; essas contagens não significam revisão manual de cada imagem.

## Gates que determinam a aprovação

O workflow de integração executa inventários de tela e API, lint, typecheck, fronteiras, orçamento, controles e Vitest; em seguida, transações reais MongoDB, build com CSP em observação, navegação sem violações, novo build com CSP aplicada e toda a suíte de navegador nos dois engines. Essa execução inclui os dois pilotos, o hub, o fluxo de publicação e RSVP, as matrizes de papéis e recursos, as confirmações, o catálogo, os formulários e os contratos de segurança.

Após os navegadores, a CI verifica a referência imutável e exige 70/70 capturas idênticas. A completude da matriz piloto, os relatórios JSON/HTML, as capturas, os traces e as evidências de CSP são anexados ao run. Os jobs independentes de dependências, Gitleaks e CodeQL continuam obrigatórios. Aprovação local ou de um PR isolado não substitui esses gates da composição.

Os flags de venda e integrações externas não são habilitados em produção por esta branch. As fixtures contêm exclusivamente credenciais, contas, eventos e cobranças sintéticas em MongoDB local descartável.
