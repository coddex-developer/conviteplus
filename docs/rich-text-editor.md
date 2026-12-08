# Editor rico — ConvitePlus

## Arquitetura
- Tiptap/ProseMirror para edição visual; extensões para imagens, tabelas, alinhamento e placeholder. Tailwind Typography para leitura, com tokens do tema existente.
- JSON validado como fonte principal. Campos de texto antigos continuam disponíveis como projeção textual; documentos antigos sem JSON são lidos sem perda de texto. Não há migração destrutiva.
- Renderização segura em React para prévias e telas interativas, HTML gerado e sanitizado no servidor onde aplicável.
- Campos: mensagem e descrição do convite, descrição do evento com ingresso, regras públicas, descrição do lote. E-mails de confirmação usam texto simples. Carteira pode imprimir informações em texto, sem QR ou autorização de acesso.
- Limites: 10.000 caracteres textuais, 100 KB de JSON, 1.500 nós, 16 níveis, 20 imagens por documento. Upload autenticado de JPG/PNG/WebP até 4 MB, com validação no servidor e Cloudinary.
- Links externos: HTTP(S), mailto e tel; âncoras internas de confirmação e compra. Sem HTML arbitrário.

## Validação
```sh
npm ci
npm run typecheck
node --test tests/rich-text.test.mjs
npm audit --audit-level=high
npm run build
```
Teste em mobile e desktop: formatar, inserir blocos via /, selecionar texto, desfazer/refazer, salvar rascunho, reabrir, publicar convite, cadastrar/duplicar lote, conferir página pública e carteira. Verifique upload real, contraste e impressão pelo navegador antes da produção.
