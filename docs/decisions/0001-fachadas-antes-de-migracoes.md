# ADR 0001 — Caracterização antes de migrações

Status: proposto.

O monólito Next.js/MongoDB atende RSVP e ingressos. A compatibilidade de convites e direitos adquiridos tem prioridade. Antes de alterações comportamentais, medir o código, registrar contratos, produzir fixtures e validar CI. Extrair serviços por interfaces compatíveis sem mudar enums, rotas, permissões ou dados. Evitar reescrita integral ou migração destrutiva. Reversão: remover apenas o commit de auditoria; nenhum dado de aplicação será alterado.
