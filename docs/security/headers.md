# Cabeçalhos e política de conteúdo

## Decisão de compatibilidade

A aplicação usa Next com `cacheComponents` e prefetch parcial. A documentação instalada de Next informa que nonce por requisição exige renderização dinâmica e não é compatível com PPR: um nonce novo não pode autenticar um script já armazenado no shell compartilhado. Trocar o modelo de cache ou remover scripts de hidratação nesta etapa alteraria o comportamento dos convites. A política efetiva é, portanto, uma proteção compatível documentada; não é descrita como uma CSP estrita baseada em nonce.

`lib/security-headers.ts` mantém `unsafe-inline` somente nas diretivas necessárias aos elementos de script do Next e aos estilos de React, editor e convites. `script-src-attr 'none'` bloqueia handlers HTML inline, `object-src 'none'` bloqueia plugins, `base-uri 'self'` impede mudança de origem base e as origens de scripts, conexões, fontes, formulários e frames são enumeradas. `unsafe-eval` não é liberado. A candidata sem scripts inline permanece em `Content-Security-Policy-Report-Only`, sem endpoint externo que receba URLs ou dados pessoais.

`instrumentation-client.ts` configura o Zod com `jitless: true` antes de inicializar os schemas no navegador. O parser de runtime conserva a validação sem tentar gerar código com `Function`. Na versão instalada, até a sondagem de suporte a eval que captura a própria exceção emite `securitypolicyviolation`; o modo sem JIT evita essa sondagem. A configuração é exclusiva do cliente e não modifica o comportamento de execução dos schemas no servidor.

Os helpers públicos de retorno do checkout ficam em `lib/checkout-return-path.ts`, sem dependências de Node. A geração e o hash do token permanecem em `lib/checkout-return.ts`, usado no servidor. Essa separação impede que o formulário de login importe transitivamente o polyfill de `node:crypto`, cujo detector de funções geradoras executava `Function("return function*() {}")` durante a hidratação e provocava uma violação no WebKit. A política continua sem `unsafe-eval`.

As imagens HTTPS históricas continuam renderizáveis por `img-src https:`. Novas gravações e uploads são limitados no servidor e vinculados ao proprietário, conforme [uploads.md](uploads.md). Essa exceção é necessária para não invalidar convites já contratados. Não permite executar scripts ou frames arbitrários.

## Observação antes de aplicação

O workflow `Ticketing validation` produz dois builds de produção em banco descartável. Primeiro usa `SECURITY_CSP_REPORT_ONLY=true` e executa os percursos de hidratação/navegação em Chromium e WebKit. O artefato registra diretiva, disposição, política e origem/local da ocorrência; URLs perdem query e fragmento. Violações da política compatível fazem o teste falhar. Depois produz outro build com a política aplicada e executa os testes completos, incluindo bloqueio de handler injetado, script de origem não autorizada, portaria e contrato HTTP. Os relatos da candidata estrita são preservados separadamente da lista de violações da política compatível.

O padrão do código é aplicar a política compatível. A variável é configuração de **build**, pois `next.config.ts` calcula os cabeçalhos na construção. Alterar somente o ambiente de um processo já construído não substitui seus cabeçalhos. A observação do CI não afirma que todas as contas, pixels de marketing ou credenciais externas de produção foram exercitados. Uma origem adicional deve ser demonstrada num preview isolado e acrescentada de forma específica.

## Outros cabeçalhos

- `X-Content-Type-Options: nosniff` e referrer limitado à origem em navegação entre sites; convites e portaria usam `no-referrer`.
- Câmera desabilitada globalmente e autorizada apenas nas duas famílias de páginas de portaria. Microfone e geolocalização permanecem desabilitados.
- `Cross-Origin-Opener-Policy: same-origin-allow-popups` conserva OAuth em popup. `Cross-Origin-Resource-Policy: same-origin` protege recursos; COEP global não é imposto porque exigiria cooperação dos provedores externos.
- `frame-ancestors 'none'` global; `/convite/:path*` aceita somente a própria origem para o preview interno. A exceção preserva a política completa.
- HSTS de um ano em produção, sem `includeSubDomains` ou `preload` antes de inventariar e comprovar HTTPS em todos os subdomínios.

## Evidências e limites

`tests/security-headers-upload.test.mjs` confere a política; `tests/browser/security-headers.spec.ts` verifica cabeçalhos e comportamento real. Não há alteração nos renderers, modelos, aberturas ou efeitos dos convites por esta política. O gate visual da integração compara a versão completa com a referência original sem aumentar tolerâncias.
