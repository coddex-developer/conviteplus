# A1 — Contextos delimitados (proposta, sem migração)

Referência estrutural: master 72f3fa0; nomes de arquivos e autenticação administrativa conferidos na árvore c0d11b6. Fronteiras e interfaces são propostas, não garantias sobre as dependências atuais. O arquivo models/AdminDB.ts está vazio: não representa um modelo ativo. O administrador é autenticado em lib/admin-auth.ts via UserDB com role admin e sessão admin.

| Contexto | Modelos / código atuais | Invariante de fronteira |
|---|---|---|
| Identidade e acesso | UserDB (admin/organizador), GuestAccountDB, SessionDB, GuestOtpDB, GoogleOAuthFlowDB | Autenticação, ator e escopo; não decide cobrança |
| Organização | OrganizationDB, OrganizationMemberDB | Vínculo e perfil; não decide limites |
| Eventos | EventDB, event-publication-status | Ciclo de vida e modalidade; não altera direitos diretamente |
| Convite e personalização | InvitationTemplateDB, InvitationRevisionDB, invitation-design, EventDB.invitationPublished | Preservar schema, aparência e dados antigos |
| RSVP e convidados | RSVPDB, IndividualInvitationDB, GiftItemDB, ParticipationRequestDB | Acompanhantes/cotas; não emitir ingresso |
| Ingressos | EventTicketConfigDB, EventTicketLotDB, EventTicketOrderDB, EventTicketDB, TicketGatePermissionDB, TicketCouponDB, TicketTransferDB, TicketWaitlistDB | Estoque, titularidade, QR e reembolso por evento |
| Cobrança e direitos | PlanDB, SubscriptionDB, CheckoutChargeDB, CheckoutOrderDB, EventPublicationDB, BillingLedgerDB, lib/billing.ts | Benefício, cobertura e ledger idempotentes; preservar crédito adquirido |
| Pagamentos | PaymentDB, WebhookEventDB, MercadoPagoSettingsDB, TicketPaymentObservationDB, TicketSellerDB | Traduzir estado do provedor; separar teste/produção e planos/marketplace |
| Comunicação | NotificationOutboxDB, NotificationSettingDB, EmailNotificationDB, EmailNotificationTemplateDB, TicketMailDB | Entrega e preferências; decisão de negócio no contexto de origem |
| Suporte | SupportTicketDB, SupportMessageDB | Acesso restrito ao solicitante e equipe autorizada |
| Plataforma/Admin | AdminSettingsDB, AuditLogDB, FeatureFlagDB, TicketingSettingsDB, lib/admin-dashboard-metrics.ts | Configuração, auditoria e métricas; sem bypass de autorização |

```mermaid
flowchart LR
  UI[UI e rotas] --> ID[Identidade e acesso]
  UI --> EV[Eventos]
  EV --> ORG[Organização]
  EV --> CONV[Convite e personalização]
  EV --> RSVP[RSVP]
  EV --> T[Ingressos]
  EV --> B[Cobrança e direitos]
  T --> P[Pagamentos]
  B --> P
  RSVP --> O[Outbox transacional proposto]
  T --> O
  B --> O
  EV --> O
  O --> C[Comunicação]
  O --> A[Plataforma e auditoria]
  UI --> S[Suporte]
```

Fronteiras futuras: interfaces públicas e eventos de domínio; domínio puro sem Next/Mongoose. O outbox único é proposta, não está homologado. Atualmente EventDB compartilha dados de design, cobrança e ingresso; billing.ts também controla cotas. Extrair via fachadas mantendo transações e permissões. Nenhum enum ou dado deve mudar nesta etapa.
