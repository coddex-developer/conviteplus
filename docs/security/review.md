# Etapa 4 — revisão de segurança

## Escopo e integração

PR #46 sobre `refactor/phase-3-api-foundation` (PR #45). Os 129 arquivos de rota permanecem cobertos pelo contrato HTTP; os recursos de privacidade ampliam a API para 192 métodos exportados e 96 entradas JSON. Os schemas e o OpenAPI são gerados e conferidos contra o código. As etapas anteriores têm PRs próprios e uma validação conjunta antes de qualquer conclusão de compatibilidade.

As verificações usam fixtures sintéticas, serviços simulados e replica set MongoDB descartável. Não houve merge em `master`, deploy, execução de cobrança/e-mail real, alteração de firewall, secret ou banco de produção.

## Matriz dos doze requisitos

| Requisito | Implementação e decisão | Evidência reproduzível |
|---|---|---|
| 1. CSP e cabeçalhos | Política compatível primeiro observada, depois aplicada; scripts/frames/conexões enumerados; handlers inline bloqueados; PPR e imagens históricas têm exceções explícitas; câmera somente na portaria | Dois builds no workflow; testes de cabeçalhos e navegação em Chromium/WebKit; [headers.md](headers.md) |
| 2. CSRF e sessões | Contrato autentica antes do corpo, origem validada nas mutações, cookies HttpOnly/Secure/Strict admin, sessão admin 2h, rotação por login, versão de credencial/fator e reautenticação de 15min | Testes de sessão e contratos; matriz HTTP com sessões reais e origem estrangeira; Mongo de MFA |
| 3. Autenticação | TOTP obrigatório, desafios de uso único, recuperação sem bypass, limite progressivo durável, auditoria de login, OTP preservado, OAuth state vinculado ao navegador e PKCE, autoridade de e-mail Google | Vetores RFC6238; concorrência/replay/rollback/suspensão reais; regressões de tomada de conta; [authentication.md](authentication.md) |
| 4. Autorização | Conferência de organização e evento antes do processamento; fluxo separado para grant de portaria; isolamento por papel, conta e recurso | Inventário de todas as operações privadas; duas organizações e duas contas convidadas; permissões de owner/manager/externo, grants revogados/expirados |
| 5. Uploads | Limite server-side, decode de formato/pixels/frames, regravação sem metadados, pasta/conta/tipo/bytes/recibo, propriedade transacional e exclusão comprovada | Sharp real em fixtures; falhas do provedor simuladas; Mongo de posse/rollback; [uploads.md](uploads.md) |
| 6. XSS | Allowlist existente mantida e ampliada, imagens ricas raster e URLs restritas, campos de design validados, handler HTML bloqueado pelo navegador | Regressões HTML/SVG/URL e design; testes de injeção no navegador; convites históricos preservados |
| 7. Pagamentos e webhooks | HMAC canônico, correlação assinada, recibo durável de replay/lease, conciliação de domínio idempotente, logs sem mensagem arbitrária e novos segredos com chave independente | Mongo de concorrência e retry; testes de collector/ambiente/valor/rollback e criptografia; [payments-and-gate.md](payments-and-gate.md) |
| 8. Portaria | Conferência online e consumo atômico preservados; entrada manual auditada, alertas de recusas repetidas, novas permissões de 30 dias e revogação imediata | Check-in unitário/Mongo; matriz real de grant/expiração/revogação; contador não autoriza entrada |
| 9. Privacidade | Exportação paginada com projeções e sessão recente; encerramento elegível atômico; pendência fundamentada quando há obrigação; fila de foto e retenção minimizada; serialização contra novos compromissos/notificações | Mongo com duas contas, exclusão/rollback/concorrência, retenção e não envio; [privacy.md](privacy.md) |
| 10. Supply chain | Dependências diretas exatas, lock consistente, ações por SHA, Dependabot/cooldown, audit, CodeQL e Gitleaks de árvore/histórico com saída redigida | Workflows `Security review` e `CodeQL`; [operations.md](operations.md) |
| 11. Administração | Auditoria append-only no modelo, prontidão somente leitura, instruções de firewall/privilégio mínimo e recuperação excepcional, sem rota que contorne MFA | Mongo tenta alterar/apagar auditoria; sessão MFA protege `/admin/prontidao`; [operations.md](operations.md) |
| 12. CI | Unitários, tipos, inventário, Mongo real, observação CSP, enforcement, browser e acessibilidade; validação conjunta com etapas anteriores | Resultados do commit publicado; artefatos de inventário, matriz HTTP, CSP e secret scan |

## Decisões que preservam contratos existentes

- O nome dos cookies permanece compatível; a prova MFA adicional invalida sessões administrativas legadas após implantação. Não existe migração silenciosa de todos os papéis para `__Host-`.
- PPR continua habilitado. A CSP aplicada permite os scripts inline de bootstrap e estilos necessários, com a candidata sem scripts inline em observação. Não se declara CSP estrita com nonce.
- URLs HTTPS históricas de imagens e grants legados sem prazo não são apagados nem invalidados em massa. Novas gravações usam as regras reforçadas, e renovar grant estabelece prazo.
- Não há janela curta para timestamps antigos de webhook, porque o provedor reentrega notificações por horas/dias. O recibo durável e a idempotência financeira protegem repetição.
- Encerrar conta não cancela ingresso, assinatura, crédito ou pagamento para tornar a exclusão possível. A solicitação permanece registrada quando uma obrigação impede conclusão e explica o motivo.
- Dados financeiros e a auditoria preservam o período operacional/jurídico aplicável. O código não inventa um prazo legal universal; os dados transitórios de comunicação têm minimização técnica documentada.

## Registro de verificação

A execução local desta implementação confirma tipos, lint dos arquivos alterados e testes unitários. Mongo real, navegador e scanner são gates executados no CI; resultados devem ser registrados pelo SHA efetivamente validado, sem confundir runs de commits anteriores. A conclusão conjunta também exige os gates das etapas 0–3 e a preservação dos convites. Resultados e links finais serão anexados após os workflows deste lote terminarem.
