# Auditoria de bundles por rota

Executar `npm run build` e `node scripts/audit-bundle.mjs`. O CI coleta um JSON após o build, sem dependências novas e sem executar os manifests JavaScript gerados: apenas interpreta a atribuição JSON de referência de clientes do App Router. Usa build-manifest.json para runtime compartilhado e app-paths-manifest.json para inventariar as páginas compiladas.

- entryAssets: entradas JS/CSS e runtime declarado, sem CSS inline.
- referencedAssets: união das entradas e chunks referenciados pelos módulos clientes; pode incluir caminhos condicionais/lazy. Não equivale a First Load JS, bytes efetivamente transferidos ou custo de execução.
- bytes brutos e estimativas gzip nível 6 e Brotli qualidade 5, sem contagem repetida dentro de cada rota.
- cobertura e arquivos ausentes explícitos; nenhum relatório de rota sem manifest deve ser interpretado como tamanho zero. O comando falha se nenhuma rota for medida.
- ranking de arquivos pesados e compartilhados. A análise é de assets, não atribuição por pacote; complementar com o analyzer do Turbopack e medidas de navegação antes de definir orçamentos.
- O formato de manifest é interno ao Next.js e pode mudar. Os testes sintéticos validam parser e contagem; a compatibilidade real e as medidas precisam do CI integrado.

Não mudar configuração de build, dependências, produção ou convites. Registrar resultados do primeiro build aprovado em docs/audit após revisão.

## Resultado medido — 08/12/2026

Commit b7e760284e1924f7d424fef7d06bd9f09f59c7e2, [CI 48082157590](https://github.com/coddex-developer/conviteplus/actions/runs/48082157590), artefato 16176698620. ZIP conferido (CRC e SHA-256 067033787df7116a3ca1ce8a34d0a9479fefadbc39c602e9c2bb9bfd0e228711).

- 88/88 entradas compiladas medidas, incluindo 86 páginas do inventário e duas internas (_not-found, _global-error); nenhum asset referenciado ausente.
- 115 arquivos JS/CSS estáticos únicos: 4.727.056 bytes brutos, 1.474.199 gzip, 1.376.365 Brotli.
- 6 arquivos comuns a todas as entradas: 557.616 bytes brutos, 171.980 gzip, 163.015 Brotli.
- O CSV route-bundle-baseline.csv registra os totais referenciados de cada entrada; não somar linhas porque os assets são compartilhados.

Maiores entradas por bytes brutos referenciados: edição/criação de evento (1.958.110 cada), gestão de ingressos (1.535.150), detalhe de evento organizador (1.344.730), detalhe admin (1.344.273). A rota pública de convite referencia 1.278.559 bytes (391.574 estimados gzip); home 691.381 (217.317 gzip). Não representam download inicial. A análise aponta prioridades, mas não atribui módulos a bibliotecas. Não mexer na UI durante a descoberta.
