# Etapa 4 — revisão defensiva de segurança

Base: commit a2e114c, PR #45, com CI verde. PR empilhado sobre refactor/phase-3-api-foundation para evitar repetir as 129 migrações e não alterar master. Quando #45 for integrada, reavaliar base, conflitos e todos os gates. Escopo: sistema próprio, fixtures sintéticas e serviços isolados. Não testar produção sem ambiente autorizado.

## Registro dos 12 requisitos do roteiro

| Requisito | Evidência inicial | Situação / aceite |
|---|---|---|
| 1. Headers/CSP | next.config.ts já define políticas pontuais de portaria, convites e ingressos | Pendente: inventariar origens reais e embeds, consultar docs locais Next, CSP Report-Only em preview, verificar violações legítimas e só depois impor; preservar câmera na portaria e renderização de convites |
| 2. CSRF/sessões | shared/http/contract, lib/session.ts | Novas sessões admin de 2h em vez de 8h; organizer/guest 8h mantidas, cookie HttpOnly/Secure em produção/SameSite Strict admin e Lax demais; tokens hash e logout por papel preservados. Teste adicionado. Ainda revisar rotação, revogação de sessões anteriores, prefixo __Host- com migração e reautenticação |
| 3. Autenticação | lib/admin-auth.ts, lib/guest-otp.ts, app/api/auth/route.ts | Comparação de credenciais com digests de tamanho fixo e avaliação dos dois campos; OTP não expõe mais detalhes SMTP ao usuário/log. Testes adicionados. MFA TOTP, PKCE, enumeração e avisos de login ainda a verificar/implementar; sem habilitar MFA sem recuperação e implantação segura |
| 4. Autorização | inventário PR #45 e testes de duas contas | Pendente: matriz autenticada papel × recurso × ação, incluindo duas organizações; probes anônimos da fase 3 não equivalem a isso |
| 5. Upload | lib/profile-photo.ts valida conta, caminho, tipo e host do retorno; lib/cloudinary-assets.ts | Pendente: assinatura/preset, metadados, vínculo de ativo ao proprietário, URLs externas e compatibilidade de convites históricos |
| 6. XSS | lib/rich-text/html.ts e tests/rich-text.test.mjs têm allowlist e casos de XSS | Pendente: ampliar regressões de HTML, SVG, atributos e InvitationDesign, sem remover personalização |
| 7. Pagamentos | PR #45 tem testes de idempotência e rollback | Pendente: revisão de webhook, replay, rotação de segredos, logs, reembolsos e conferência do provedor em sandbox |
| 8. Portaria | lib/ticketing/gate-permission.ts e testes de check-in da fase 3 | Pendente: padrões suspeitos, auditoria manual, expiração e revogação de equipe |
| 9. Privacidade/LGPD | sentry.server.config.ts usa allowlist de eventos e descarta payloads/PII; OTP agora emite somente categoria fixa de falha | Pendente: inventário de dados, retenção, exclusão/exportação e revisão de logs restantes; revisão jurídica fora do escopo técnico inicial |
| 10. Supply chain | .github/dependabot.yml, Security review e CodeQL | Pendente: secret scanning, pinagem, revisão lockfile, política de pacotes recentes e configuração do repositório |
| 11. Admin | lib/admin-auth.ts valida conta ativa e credenciais configuradas | Pendente: IP/firewall, trilha de auditoria crítica, break glass e prontidão somente leitura |
| 12. CI | Testes de sessão, autenticação e falha OTP adicionados; workflows preparados para base empilhada | Pendente: CI deste head, testes de headers e matriz completa de autorização e demais itens |

## Decisões deste primeiro lote

- Prazo administrativo de 2h para sessões novas, escolhido como redução conservadora. Sessões antigas mantêm sua expiração até revogação/expiração; não derrubar usuários em produção nesta entrega. Sem alterar TTL do banco ou cookie name.
- Digest fixo para comparação de credenciais reduz diferença de tamanho e curto-circuito; não significa que todo fluxo de login é constante em tempo. Rate limit legado preservado.
- Falhas SMTP retornam mensagem genérica e categoria fixa nos logs, ainda com status 502 e invalidação do OTP pendente; configuração detalhada permanece no diagnóstico administrativo autorizado.
- Nenhum teste novo foi executado localmente neste incremento; CI é a evidência de validação. Não alterar Next config antes de consultar documentação instalada e caracterizar CSP.
- Não aplicar flags, alterações de conta, índices, cobrança, e-mails reais, regras de firewall ou segredos em produção.

## Gate de encerramento

Cada linha deve ter mudança ou justificativa, teste e evidência. CSP só será imposta após período observável em Report-Only e validação dos fluxos legítimos. Matriz de autorização autenticada verde, CI completo e compatibilidade de convites são requisitos. Revisar também a integração das fases anteriores antes de deploy. A fase 4 está aberta.
