# Auditoria de bundles por rota

Executar `npm run build` e `node scripts/audit-bundle.mjs`. O CI coleta um JSON após o build, sem dependências novas e sem executar os manifests JavaScript gerados: apenas interpreta a atribuição JSON de referência de clientes do App Router. Usa build-manifest.json para runtime compartilhado e app-paths-manifest.json para inventariar as páginas compiladas.

- entryAssets: entradas JS/CSS e runtime declarado, sem CSS inline.
- referencedAssets: união das entradas e chunks referenciados pelos módulos clientes; pode incluir caminhos condicionais/lazy. Não equivale a First Load JS, bytes efetivamente transferidos ou custo de execução.
- bytes brutos e estimativas gzip nível 6 e Brotli qualidade 5, sem contagem repetida dentro de cada rota.
- cobertura e arquivos ausentes explícitos; nenhum relatório de rota sem manifest deve ser interpretado como tamanho zero. O comando falha se nenhuma rota for medida.
- ranking de arquivos pesados e compartilhados. A análise é de assets, não atribuição por pacote; complementar com o analyzer do Turbopack e medidas de navegação antes de definir orçamentos.
- O formato de manifest é interno ao Next.js e pode mudar. Os testes sintéticos validam parser e contagem; a compatibilidade real e as medidas precisam do CI integrado.

Não mudar configuração de build, dependências, produção ou convites. Registrar resultados do primeiro build aprovado em docs/audit após revisão.
