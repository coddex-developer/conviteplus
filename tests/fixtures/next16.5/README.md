# Manifest real do Next.js 16.5

`client-reference-manifest.js` é uma cópia integral de `server/app/_not-found/page_client-reference-manifest.js`, emitido por `next build` com Next.js 16.5.0/Turbopack na composição local do projeto. Não foi minificado nem reescrito para o teste. SHA-256: `656a248136b5adf2dce8a1712c04fc89be17e2b24411c5ea32eed101bdc73368`.

O teste lê o arquivo como texto; nunca o importa nem executa. Os oito caminhos JS/CSS esperados são listados independentemente no teste. As mutações de segurança verificam que fontes fora da gramática conhecida falham sem executar instruções.
