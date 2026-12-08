# Fechamento da Etapa 0 — execução concentrada

- CI 48088098942: 158/158 unitários, 160/160 navegador, piloto 12/12, 32 PNGs, nenhuma ausência/duplicata. Gate estrito bloqueado por Aurora de Cristal WebKit (30.266 pixels de 4.854.330; delta máximo 1). Referência original não alterada.
- Lote sem efeito: run 48088150809, 348 casos, branch de auditoria isolada. Os demais dez efeitos foram preparados em um workflow matricial com até três jobs simultâneos, sem fail-fast, sem escrita de Git, sem dados reais. Total 3.480 casos adicionais. O ambiente usa MongoDB descartável e artefatos de três dias; preservar relatórios e revisar consumo de storage.
- Reproduzir os dois modelos divergentes em original 2781c3f e candidato no mesmo runner, usando o mesmo harness, mesmas fixtures e browsers. O job de reprodução é diagnóstico; não altera a referência nem reduz o rigor do gate. Se ambos coincidirem entre si, investigar a variação em relação ao ZIP arquivado; se divergirem, investigar código/runtime. Não declarar equivalência por mera aprovação do build.
- Migração nativa da suíte de ingressos e dos testes de branding, webhook e notificações submetida ao CI. A suíte grande identity-tenancy permanece com carregador legado; não remover cobertura para obter aprovação artificial.
- Não há merge, deploy de produção, pagamento real ou conclusão formal enquanto os critérios estiverem abertos. O objetivo é concluir as verificações existentes sem ampliar novamente o escopo.

## Continuação — evidência verificada nos workflows

- [CI 48092644657](https://github.com/coddex-developer/conviteplus/actions/runs/48092644657), head 93510db: 158 testes unitários (26 arquivos) e 160 testes Playwright passaram; o gate visual falhou em 1/70 capturas, Aurora de Cristal mobile WebKit (30.266/4.854.330 pixels, 0,62348%, delta máximo de canal 1). CodeQL e Security review passaram. Não contabilizar este CI como verde.
- [Reprodução pareada 48107850055](https://github.com/coddex-developer/conviteplus/actions/runs/48107850055), branch audit/visual-reproduction, commit 02cc3e5: 4 testes passaram no original e 4 no candidato; comparação estrita 4/4 idênticas. Isso sustenta equivalência dos dois modelos nas condições do mesmo runner, mas não prova a causa da diferença com a referência arquivada nem substitui o gate de 70 capturas.
- A reprodução anterior falhou por filtro de títulos incorreto (`baseline-` em vez de `baseline: `). O fix validado na branch diagnóstica foi sincronizado na branch de auditoria no commit dc11709, sem mudanças de runtime, golden, máscaras ou tolerância. O novo CI do PR ainda requer verificação.
- [Matriz restante 48091106341](https://github.com/coddex-developer/conviteplus/actions/runs/48091106341): os dez jobs por efeito concluíram com sucesso. Com o [lote sem efeito 48088150809](https://github.com/coddex-developer/conviteplus/actions/runs/48088150809), a execução planejada de 3.828 cenários foi concluída pelo CI; não houve inspeção manual integral dos PNGs nem download/validação independente dos ZIPs. Movimento real continua fora da matriz com reduced motion.
- Os artefatos da matriz expiram em 11/12/2026. Registrar os digests fornecidos pelo GitHub não equivale a arquivar as imagens. Preservar externamente os ZIPs necessários antes da expiração. Há duas entradas com nome reveal; a menor é evidência adicional de natureza não confirmada, não uma segunda matriz completa.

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

O documento mestre revisado encerra com uma regra de amostragem representativa que substitui a exigência cartesiana das seções 1.3 e 4; não ampliar a matriz novamente sem necessidade. Ainda falta a caracterização de efeito em movimento controlado e revisão visual das referências representativas. Gate aberto até a equivalência estrita da referência arquivada e demais critérios aplicáveis, com revisão do proprietário. Sem merge, deploy ou pagamento real.
