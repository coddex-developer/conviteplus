# Fechamento da Etapa 0 — evidência verificável

## Checkpoint aprovado

A etapa 0 isolada passou integralmente no commit `13504eaa0452f6ebc8f84c37edb24207689690ea`, [run 48161689042](https://github.com/coddex-developer/conviteplus/actions/runs/48161689042): **158 testes Vitest nativos em 26 arquivos, uma suíte MongoDB real, 162 testes de navegador e 70/70 capturas RGBA exatamente iguais à referência histórica**. Lint, tipos, build, auditoria de bundle, completude da matriz piloto, Security review e CodeQL também foram aprovados. Os registros históricos abaixo preservam as falhas anteriores e o diagnóstico que as resolveu.

O relatório de comparação, artefato `16219635511`, foi baixado e verificado por SHA-256 e CRC. [phase0-visual-proof.json](../audit/phase0-visual-proof.json) preserva os resultados e hashes de cada uma das 70 imagens. O ZIP do relatório tem SHA-256 `8787ee6380475eefd0eaa1e0e106ce5acf73a9c0342c372dd34d8ff6d6a7a9d3`. O arquivo histórico continua inalterado. Essa aprovação se refere ao checkpoint identificado; a integração das etapas deve passar novamente pelo mesmo gate.

## Prova pareada da integração

A [reprodução 48163274917](https://github.com/coddex-developer/conviteplus/actions/runs/48163274917) passou com o original `2781c3fe875d8e9eb2b52c0be7ada4a073ba225c` e o candidato integrado `e4f0cdfa5539cca463dfc5600e86c103d5dc8c7a`. Ambos executaram os mesmos 66 testes de captura, com configuração original, fixtures, versão Playwright e pacote de browsers conferidos. A única alteração permitida no checkout original foi o helper de captura; o código de produção permaneceu intacto.

As três comparações foram aprovadas independentemente: **original × candidato 70/70; original × referência histórica 70/70; candidato × referência histórica 70/70**. Todos os 210 registros têm zero pixels modificados, delta máximo de canal zero e hashes RGBA coincidentes. [visual-warmup-reproduction.json](../audit/visual-warmup-reproduction.json) preserva os relatórios completos, commits, status e hashes. O artefato `16217727955`, de 170.406.665 bytes, foi baixado, validado por CRC e SHA-256 `746ad2495d5497d204b0c5c2da3cee064925c1a6294a1b7da7d4704835389f90`. O arquivo histórico e o comparador continuaram congelados, sem máscara, tolerância ou aprovação automática. Novos commits continuam sujeitos ao gate estrito da PR de integração.

## Cobertura executada

A execução da matriz terminou: **3.828 cenários, 10.208 capturas, nenhuma ausência e nenhum erro de completude**. Cada um dos onze efeitos executou 348 casos e produziu 928 capturas. Os logs finais de todos os jobs foram lidos e seus relatórios `Matrix evidence` foram preservados em [matrix-closure.json](../audit/matrix-closure.json). O run sem efeito é [48088150809](https://github.com/coddex-developer/conviteplus/actions/runs/48088150809); os outros dez efeitos estão em [48091106341](https://github.com/coddex-developer/conviteplus/actions/runs/48091106341).

O documento mestre revisado adota amostragem representativa no lugar de ampliar novamente a matriz cartesiana. Foram inspecionadas doze composições móveis: Aurora de Cristal, Retrato Dividido, Pôster Neon, Jardim Emoldurado, abertura envelope, abertura mágica, clássico legado, Blocos Contemporâneos, Carta Dourada, Diploma de Honra, Dois Palpites e Memórias Polaroid. Não houve corte de conteúdo nas composições amostradas. O contraste herdado do cabeçalho de convidado sobre certos temas claros foi registrado; a referência não foi alterada para ocultar esse fato. Isso não declara inspeção manual das dez mil imagens.

O efeito mágico também possui caracterização separada com movimento real. O teste pausa e avança as animações CSS em instantes conhecidos, confere posição/opacidade, captura dois estados e verifica a preferência por movimento reduzido em Chromium e WebKit. A matriz com `reducedMotion` não é usada como prova de movimento.

A [CI 48148557674](https://github.com/coddex-developer/conviteplus/actions/runs/48148557674) confirmou lint, typecheck, **158 testes Vitest nativos em 26 arquivos**, transações MongoDB, build, métricas de bundle e **162 testes de navegador**. O gate de comparação visual dessa execução permaneceu vermelho em uma captura, conforme a investigação abaixo; não contabilizar esse run como integralmente verde. As suítes antigas de identidade, notificações, branding, webhook e ingressos usam imports nativos e mocks explícitos, sem carregador que transpila o código testado manualmente.

## Referência imutável e reprodução

A referência continua sendo o commit `2781c3fe875d8e9eb2b52c0be7ada4a073ba225c`, run `48059018689`, artefato `16167356749`: 70 PNGs e 62 registros de geometria. O ZIP de 85.181.947 bytes foi preservado no Git sob `refs/tags/audit-visual-reference-2781c3f`, commit `1dfb534044d5d3a8ae333f873d2dfab484df8445`. O conteúdo recuperado desse ref foi novamente verificado com SHA-256 `2408d74e4a206bc866d04d2917abdefcd577ea69c1552b7c7daf1d9323df2167`; a cópia baixada também passou CRC do ZIP. A retenção temporária do Actions não é mais a única cópia dessa referência.

A reprodução pareada inicial [48107850055](https://github.com/coddex-developer/conviteplus/actions/runs/48107850055) comparou dois modelos em dois browsers: 4/4 capturas iguais entre original e candidato, mas com o harness novo. Isso não isolava o efeito do harness em relação ao arquivo histórico.

A reprodução completa [48151342254](https://github.com/coddex-developer/conviteplus/actions/runs/48151342254) conservou **o commit, a configuração Playwright, as fixtures e o teste original sem alterações**. Ambos os builds passaram os 66 testes da captura original. O arquivo produzido, artefato `16211552394`, tem 170.380.455 bytes; CRC e SHA-256 `0a348e7c27b9b57beb1648a81d1509337cebd904e2ac53a0141f13b3acca8a72` foram verificados após download.

A comparação local desse original intacto contra o arquivo histórico foi **70/70 exatamente idêntica**. Portanto, a hipótese de uma referência histórica irreproduzível foi descartada. O candidato com o mesmo harness original apresentou apenas uma variação no logo de rodapé de Dois Lados da História desktop; Aurora de Cristal WebKit coincidiu exatamente. Relatórios completos estão em [visual-original-replay.json](../audit/visual-original-replay.json).

A captura posterior que aguardava decodificação de imagens e dois frames em todos os browsers estabilizou os logos do Chromium, mas introduziu a variação de rasterização de um canal em Aurora WebKit (30.266 pixels de 4.854.330, delta máximo 1). A correção mantém o protocolo original do WebKit e aplica a sincronização do logo somente ao Chromium, onde a corrida foi observada. Nenhum golden, máscara, pixel, tolerância ou estilo de produção foi alterado. O comparador continua bloqueando qualquer diferença de RGBA, arquivo ausente, dimensão divergente ou captura adicional.

O ajuste final controla a ordem da rasterização no Chromium: o mesmo PNG é exibido em tamanhos diferentes, e o primeiro raster armazenado influenciava a redução posterior. O helper aguarda o logo visível do header e realiza uma captura descartada da viewport antes de sincronizar o footer. Não altera o DOM, o estilo de produção, o arquivo comparado ou o critério de aprovação, nem repete tentativas até obter uma imagem conveniente. O resultado do checkpoint acima confirma as 70 capturas de referência sem exceções: cada imagem tem zero pixels modificados e delta máximo de canal zero.

## Artefatos da matriz

A tabela abaixo registra metadados informados pelo GitHub. Os onze ZIPs completos da matriz não foram baixados nem arquivados integralmente; os relatórios de completude, a referência original e as amostras revisadas são evidências distintas. A regra de amostragem do documento mestre não exige manter dez gigabytes de imagens redundantes. A entrada pequena `reveal` não é contada como uma segunda matriz.

| Artefato | ID | Bytes | Digest informado pelo GitHub | Expiração UTC |
|---|---:|---:|---|---|
| conviteplus-matrix-none | 16182671026 | 956656481 | `sha256:0f1b4c3f2e89ef473ec96c535bcd965cc38d9c7e686fd9aefda0e91e253c0058` | 2026-12-11T15:17:55Z |
| conviteplus-matrix-reveal | 16189207808 | 18829 | `sha256:036599538230f20dae9b92d43c8726c85de2843ca40ad2126647cd50bf9c0a0e` | 2026-12-11T16:35:09Z |
| conviteplus-matrix-reveal | 16189058982 | 957751063 | `sha256:5e505e4b7a3cb70fc7ebafdfb4f4c3873ad9abac3063d1a6d7c89536025ca190` | 2026-12-11T16:54:19Z |
| conviteplus-matrix-rising-petals | 16188197594 | 963299319 | `sha256:c5a507f8d6cf5e029499430f84e2a2f6773efa7c43ca3e876fe5e9fdf2ba9d1a` | 2026-12-11T16:24:27Z |
| conviteplus-matrix-rising-hearts | 16187271869 | 963073222 | `sha256:468698b4a5caf6a7025ed20a12f2c69fe697145c456f69644062154aef48ac6e` | 2026-12-11T16:15:51Z |
| conviteplus-matrix-premium-confetti | 16185148549 | 964506774 | `sha256:e781a265f7f7478199f7de06cf272f009be8b304e75c163f7df95a168a72bc3d` | 2026-12-11T16:06:08Z |
| conviteplus-matrix-fireworks | 16185135740 | 962010282 | `sha256:947ad97377e6b80edcca9ce679afeb5d47d6b04ee5e4bbd33d6d69e1d250cae7` | 2026-12-11T15:47:34Z |
| conviteplus-matrix-magic | 16185038522 | 958985423 | `sha256:b3aa9f70b0ff68bff56a8159749883c3f115171f3f981588e419be35d3d14951` | 2026-12-11T16:01:32Z |
| conviteplus-matrix-stars | 16184044591 | 958114919 | `sha256:52903b9376942a180ae2488655031f5267cdaa4ee91585f02c3c582b5a10a606` | 2026-12-11T15:46:22Z |
| conviteplus-matrix-confetti | 16183116864 | 958900531 | `sha256:e0321e806fb19ad37dbabc5b84a2d9fe6986b8ee88c31f994c51e8fc33da7068` | 2026-12-11T15:34:44Z |
| conviteplus-matrix-hearts | 16182587610 | 958248008 | `sha256:42c4902b9ba3af1e12c4baf1c3e8544e2c2991d3e7380fca3e69bc6e83de8a89` | 2026-12-11T15:29:15Z |
| conviteplus-matrix-petals | 16182184428 | 958354807 | `sha256:5691b4f68e9a03c352fa51239ab82042122d417c410ab771034cdbfb172aa6c0` | 2026-12-11T15:28:41Z |

## Gate de integração

A CI de cada candidato e a CI conjunta das etapas devem manter lint, typecheck, Vitest, transações MongoDB, build, jornadas reais, acessibilidade e a comparação estrita de 70 capturas. A suíte da etapa 0 é incorporada à integração sem remover suas asserções. Os checks e artefatos do commit avaliado são a evidência final; os runs históricos vermelhos acima permanecem documentados. Não há merge em `master`, deploy, pagamento real, comunicação externa ou acesso a dados de produção associado a esta auditoria.
