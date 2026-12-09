# Auditoria de bundles por rota

Executar `npm run build` e `node scripts/audit-bundle.mjs`. O CI coleta um JSON após o build, sem dependências novas e sem executar os manifests JavaScript gerados: interpreta a atribuição JSON legada ou os dados compactados do Turbopack 16.5. Usa build-manifest.json para runtime compartilhado e app-paths-manifest.json para inventariar as páginas compiladas.

- entryAssets: entradas JS/CSS e runtime declarado, sem CSS inline.
- referencedAssets: união das entradas e chunks referenciados pelos módulos clientes; pode incluir caminhos condicionais/lazy. Não equivale a First Load JS, bytes efetivamente transferidos ou custo de execução.
- bytes brutos e estimativas gzip nível 6 e Brotli qualidade 5, sem contagem repetida dentro de cada rota.
- cobertura e arquivos ausentes explícitos; nenhum relatório de rota sem manifest deve ser interpretado como tamanho zero. O comando falha se nenhuma rota for medida.
- ranking de arquivos pesados e compartilhados. A análise é de assets, não atribuição por pacote; complementar com o analyzer do Turbopack e medidas de navegação antes de definir orçamentos.
- O formato de manifest é interno ao Next.js e pode mudar. Os testes sintéticos validam parser e contagem; a compatibilidade real e as medidas precisam do CI integrado.

## Compatibilidade com Next.js 16.5

O build do Next.js 16.5 emite uma função imediatamente invocada com tabelas de strings e listas, referências por índice e os helpers de compactação `r`, `e` e `n`. O leitor usa o parser de sintaxe do TypeScript já instalado no projeto; não usa `eval`, `vm`, importação do manifest nem execução dos helpers. Aceita somente declarações constantes, literais, concatenação de strings, referências limitadas aos índices existentes e expansões dos três helpers cujas árvores sintáticas correspondem aos modelos conhecidos. Instruções extras, chamadas desconhecidas, helpers alterados, destinos inesperados, índices fora dos limites e sintaxe inválida interrompem a auditoria.

O formato JSON anterior continua aceito. A coleta considera `entryJSFiles` e `entryCSSFiles`, utilizados nos manifests reais, além dos aliases legados `entryJS` e `entryCSS`; runtime, entradas e módulos continuam deduplicados. Os totais novos podem incluir CSS e entradas que o coletor anterior não contabilizava. Isso corrige a medição, não altera o bundle nem reescreve a referência histórica abaixo.

O arquivo `tests/fixtures/next16.5/client-reference-manifest.js` é uma captura integral de um manifest emitido pelo build local, incluindo as formas de compactação observadas. O teste verifica os oito assets JS/CSS esperados, além da contagem de arquivos e bytes no relatório. A leitura de todos os manifests emitidos e a auditoria completa do build verificam a compatibilidade além dessa amostra. As instruções locais consultadas são `node_modules/next/dist/docs/app/api-reference/turbopack.md` e `node_modules/next/dist/docs/app/guides/upgrading/version-16.md`; o formato interno é confirmado pelo artefato gerado, pois não é uma API documentada nesses guias.

Na verificação local da correção, os 17 testes dirigidos passaram e os 228 manifests emitidos foram interpretados. A auditoria do build Next.js 16.5 mediu 95/95 entradas de página, sem cobertura incompleta nem assets ausentes; encontrou 140 arquivos estáticos únicos, 4.553.659 bytes brutos, 1.456.005 gzip e 1.381.496 Brotli. Esses números pertencem ao build local usado para reproduzir a incompatibilidade; o resultado da composição final deve ser confirmado pelo CI do seu próprio commit.

Não mudar configuração de build, dependências, produção ou convites. Registrar resultados do primeiro build aprovado em docs/audit após revisão.

## Resultado medido — 08/12/2026

Commit b7e760284e1924f7d424fef7d06bd9f09f59c7e2, [CI 48082157590](https://github.com/coddex-developer/conviteplus/actions/runs/48082157590), artefato 16176698620. ZIP conferido (CRC e SHA-256 067033787df7116a3ca1ce8a34d0a9479fefadbc39c602e9c2bb9bfd0e228711).

- 88/88 entradas compiladas medidas, incluindo 86 páginas do inventário e duas internas (_not-found, _global-error); nenhum asset referenciado ausente.
- 115 arquivos JS/CSS estáticos únicos: 4.727.056 bytes brutos, 1.474.199 gzip, 1.376.365 Brotli.
- 6 arquivos comuns a todas as entradas: 557.616 bytes brutos, 171.980 gzip, 163.015 Brotli.
- O CSV route-bundle-baseline.csv registra os totais referenciados de cada entrada; não somar linhas porque os assets são compartilhados.

Maiores entradas por bytes brutos referenciados: edição/criação de evento (1.958.110 cada), gestão de ingressos (1.535.150), detalhe de evento organizador (1.344.730), detalhe admin (1.344.273). A rota pública de convite referencia 1.278.559 bytes (391.574 estimados gzip); home 691.381 (217.317 gzip). Não representam download inicial. A análise aponta prioridades, mas não atribui módulos a bibliotecas. Não mexer na UI durante a descoberta.
