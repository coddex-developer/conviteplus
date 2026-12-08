# Etapa 4 — revisão de segurança

## Escopo e integração

PR #46 sobre `refactor/phase-3-api-foundation` (PR #45), com os complementos finais no PR #47 de integração. Os 129 arquivos de rota permanecem cobertos pelo contrato HTTP. Privacidade e MFA financeiro ampliam a versão integrada para 193 métodos exportados e 97 entradas JSON; o checkpoint isolado do PR #46 tinha 192 métodos e 96 entradas JSON. Os schemas e o OpenAPI são gerados e conferidos contra o código. As etapas anteriores têm PRs próprios e uma validação conjunta antes de qualquer conclusão de compatibilidade.

As verificações usam fixtures sintéticas, serviços simulados e replica set MongoDB descartável. Não houve merge em `master`, deploy, execução de cobrança/e-mail real, alteração de firewall, secret ou banco de produção.

## Matriz dos doze requisitos

| Requisito | Implementação e decisão | Evidência reproduzível |
|---|---|---|
| 1. CSP e cabeçalhos | Política compatível primeiro observada, depois aplicada; scripts/frames/conexões enumerados; handlers inline bloqueados; PPR e imagens históricas têm exceções explícitas; câmera somente na portaria | Dois builds no workflow; testes de cabeçalhos e navegação em Chromium/WebKit; [headers.md](headers.md) |
| 2. CSRF e sessões | Contrato autentica antes do corpo, origem validada nas mutações, cookies HttpOnly/Secure/Strict admin, sessão admin 2h, rotação por login, versão de credencial/fator e reautenticação de 15min | Testes de sessão e contratos; matriz HTTP com sessões reais e origem estrangeira; Mongo de MFA |
| 3. Autenticação | TOTP administrativo e autenticador separado para ações financeiras do organizador, desafios de uso único, recuperação sem bypass, bloqueio progressivo, rotação de sessão, auditoria, OTP preservado, OAuth state vinculado ao navegador e PKCE | Vetores RFC6238; concorrência/replay/rollback/suspensão reais; regressões de tomada de conta; [authentication.md](authentication.md) |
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

O checkpoint `ee0e473745d4f653f14b27a98543859cb6cd103e` passou integralmente: [Ticketing validation 48153749336](https://github.com/coddex-developer/conviteplus/actions/runs/48153749336), [Security review 48153749207](https://github.com/coddex-developer/conviteplus/actions/runs/48153749207) e [CodeQL 48153749202](https://github.com/coddex-developer/conviteplus/actions/runs/48153749202). Foram 214 testes unitários, 9 verificações de integração, 2 percursos CSP em observação e 32 testes de navegador com enforcement, sem skip, retry ou caso instável. O scanner examinou 798 commits e a árvore atual, sem detecção fora das constantes sintéticas revisadas.

Os artefatos foram baixados e sua integridade SHA-256/CRC conferida. Por navegador, a matriz executou 257 probes anônimos/HEAD cobrindo 129 arquivos e 192 métodos; 372 requisições autenticadas cobrindo 141 operações privadas; 35 negativas entre organizações; 9 cenários de equipe/expiração/revogação. A política compatível teve zero violações em observação e em enforcement. As respostas e os dados posteriores às tentativas negadas foram conferidos, não somente os status.

O incremento final fecha a criação de histórico de aviso manual após exclusão de conta e exige timestamp de autenticação explícito nas ações de privacidade. Ele amplia os testes locais para 217 e repete os mesmos gates no CI. O SHA e os resultados finais ficam registrados no PR #46; a validação combinada das etapas anteriores é registrada no PR de integração, sem reutilizar resultados de um head diferente.

O PR #47 completa também o MFA financeiro do organizador. Seus testes exigem a prova recente antes de qualquer efeito no provedor, verificam o vínculo com sessão/usuário/organização, a rotação sem prolongar a sessão primária, a recuperação com novo fator, o bloqueio progressivo e o descarte concorrente de segredos na exclusão. A interface conserva a intenção e o nonce ao retomar uma única vez após confirmação; cancelamento do diálogo não executa a ação. Os resultados desse incremento devem ser conferidos no head final do PR #47, não nos checkpoints históricos acima.
