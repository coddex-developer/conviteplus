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

## Avanço de implementação
- Árvore do commit 72f3fa0 conferida via API Git, sem truncamento: 129 arquivos route.ts. Script audit-api-routes.mjs publica inventário por rota e métodos exportados; sinais lexicais não equivalem à revisão de guards por método. CI mantém contagem da baseline e publica Markdown/JSON.
- CI 48132848400 do contrato inicial passou typecheck, unitários, integração Mongo, build e navegador. CodeQL/Security review passaram. Os novos commits ainda precisam executar o CI.
- Primeiro endpoint migrado: PUT /api/admin/documentacao. Preserva schema, retorno {saved:true} e auditoria transacional; passa a exigir origem, 20 operações/min por administrador, tamanho máximo 131072 bytes e envelope de erro. Limite novo escolhido como padrão conservador de edição de artigo; homologar no preview. Cliente atual já interpreta message; schema extraído, não compartilhado com formulário ainda.
- RateLimitDB é alias do modelo existente, sem troca da coleção, TTL ou buckets financeiros. Novo namespace hash e rate limit genérico fail-closed em storage indisponível. Não substituir limites financeiros/portaria sem caracterização. Retry-After e log sanitizado por requestId adicionados. Teste browser usa exclusivamente banco local e sessão sintética; ainda não executado.
- Migração integral: 1/129 implementada, 128 pendentes; não encerrar etapa antes de migração, revisão por método, contratos e validação. Nenhum merge ou deploy.

## Segundo lote — administração
- Migradas GET /api/admin/saude, GET /api/admin/logs e PATCH /api/admin/funcionalidades; total implementado 4/129 arquivos de rota, ainda não homologados no último head. Guarda admin compartilhado mantém sessão ativa; falha de autenticação do serviço retorna 503. Saúde preserva shape e 503; logs mantêm filtros, limite 100 e ordenação; funcionalidades preservam pré-requisitos OAuth/SMTP e auditoria transacional. Limites novos: saúde 30/min, logs 60/min, funcionalidades 20/min. Validar cadência de UI no preview; não confundir os limites com configuração de produção aprovada.
- Corrigido scanner para detectar chamadas genéricas TypeScript de defineRoute. Evidência lexical de wrapper não significa 100% dos métodos migrados. Testes de integração em Mongo isolado cobrem negação anônima, origem cruzada, schema, formato de sucesso e auditoria do lote; flag sintética restaurada no finally. Não mexer em credenciais, cobrança ou ambientes reais.
- 125 arquivos restantes e adaptadores específicos continuam pendentes. Não declarar etapa concluída.

## Correção de CI — origem
CI 48134727483: CodeQL e Security review aprovados; 12 testes browser passaram e dois falharam na validação de artigo (403 em vez de 400). Hipótese fundamentada no guard legado: normalização localhost/127.0.0.1 pelo Next no CI. Correção fdce3fb usa nextUrl.origin quando disponível e permite somente loopback HTTP de mesma porta sob flag de banco isolado e fora da Vercel. Mantém rejeição de Sec-Fetch-Site cruzado, host encaminhado e origens externas. Teste 8e597e1 cobre restrições. Próximo CI ainda precisa validar a correção.

## Terceiro lote — convidado
- GET /api/guest/dashboard e GET/PATCH/DELETE /api/guest/notifications migrados, seis arquivos de rota no padrão candidato (123 restantes). Consultas escopadas pela identidade autenticada, respostas de sucesso preservadas, limites de 50 notificações e exclusão lógica mantidos. Rate limit: leituras 120/min, marcação 60/min, limpeza 20/min; validar cadência da UI. DELETE sem corpo é opção explícita com Origin obrigatório e rejeição de payload.
- Teste unitário de DELETE e teste HTTP com duas contas sintéticas no Mongo isolado adicionados. Paginação do dashboard e demais contratos pendentes. A correção de origem e as novas rotas aguardam CI. Nenhum merge/deploy. Não declarar etapa concluída.

## Quarto lote — histórico administrativo e suporte
- CI 48136397148: inventário, TypeScript, unitários, integração MongoDB, build, CodeQL e Security review passaram; navegador 14/16. Testes administrativos anteriormente bloqueados por Origin passaram. Dois testes de DELETE sem corpo falharam com 400. Correção d9102f8 verifica bytes reais do stream em vez de exigir body=null; 8444815 testa stream vazio e não vazio. Validação integrada ainda pendente.
- Migradas GET /api/dashboard/notifications/history, GET /api/dashboard/email-notifications e GET /api/atendimento/notificacoes. Total candidato: 9/129 arquivos, 120 restantes. Preservados formatos de sucesso, escopo de eventos legados e viewer de suporte, ordenação e paginação legadas. Rate limits novos: históricos 60/min, suporte 120/min por papel e sujeito. Testes HTTP adicionais em 86ff48f; ainda não executados no novo head. A migração para paginação por cursor e otimização de consultas permanece pendente. Nenhum merge/deploy.
