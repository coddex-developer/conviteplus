# Etapa 3 — contrato inicial das APIs

Base independente: master, sem integração com runtime. PRs anteriores ainda têm gates técnicos abertos. Este primeiro lote introduz apenas um candidato para endpoints JSON privados; não migra endpoints existentes nem altera contratos de clientes.

## Inventário inicial por padrões observados

| Superfície | Guard atual | Corpo | Rate limit / auditoria | Migração |
|---|---|---|---|---|
| POST /api/organizador/auth/codigo | sameOrigin, OTP público | readSmallJson 1024, Zod strict | allowEmailAuth por e-mail/IP, após parsing | Adaptador público separado; não mudar ordem sem testes |
| GET /api/admin/ticket-commission | getAdminSession | query limitada | allowFinancialAction | Preservar resposta legada durante transição |
| PATCH /api/admin/ticket-commission | origin exata, sessão admin | readSmallJson 512, Zod strict | allowFinancialAction, auditoria na transação | Só migrar com teste de contrato financeiro |
| /api/guest/ticket-transfer | verificar métodos e escopo em revisão completa | readSmallJson | allowFinancialAction | Pendente de caracterização |
| /api/cron/ticket-qstash | revisar assinatura/segredo | readSmallJson | revisar idempotência | Adaptador cron dedicado |
| /api/guest/auth/email/request e verify | sameOrigin e OTP | readSmallJson | allowEmailAuth | Adaptador público separado |

As três primeiras linhas foram conferidas no código integral das rotas; as demais são indicações de imports localizados por busca, não uma auditoria completa. Ainda falta inventariar métodos, autenticação, escopo, Origin, rate limit, schema e auditoria de todas as rotas; o total de 129 do prompt é histórico e deve ser recontado.

## Contrato e limites

- defineRoute, em shared/http/route.mjs, exige autorização e rate limit explícitos; mutações exigem JSON com limite e schema.
- Ordem: método, autorização injetada (incluindo papel/recurso), Origin e Sec-Fetch-Site, rate limit, leitura limitada em bytes, schema, serviço, resposta.
- Respostas de erro possuem code, message e requestId; erros inesperados não vazam mensagens internas. Cache privado/no-store. Cabeçalho X-Request-Id gerado no servidor.
- A validação de schema usa safeParse; o adaptador de produção deverá exigir Zod strict. Não confiar em dados do cliente para construir o principal ou a chave de rate limit.
- Auditoria de mutação sensível deve ocorrer dentro da mesma transação do serviço. Não criar escrita independente posterior ao commit. Não presumir que o wrapper a executa.
- A origem usa Request.url; confirmar origem canônica e comportamento no proxy/NextRequest antes de uso real. Não aceitar forwarded host arbitrário nem inserir exceções de produção.
- Falta política de erro de campos, Retry-After, logging estruturado sanitizado, tipos TS e resposta customizada de sucesso. RateLimitDB genérico, paginação, idempotência e OpenAPI ainda não implementados.
- Webhooks, cron, OTP público, uploads, redirects, downloads e streams não são cobertos pelo wrapper privado. Não migrar por bypass.
- Preservar clientes que esperam formatos legados e limites existentes. Não ativar cobrança real nem tocar em segredos.

## Aceite e rollback

Testar o contrato puro antes de selecionar uma rota não financeira de baixo risco. Comparar comportamento antes/depois, adicionar testes reais com duas organizações e validar lint/typecheck/build, Mongo e Playwright. Nenhum teste de integração de endpoint existente foi executado nesta entrega. Reverter os arquivos adicionados para rollback; nenhum dado ou configuração foi alterado.
