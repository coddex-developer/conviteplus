# ConvitePlus Ingressos

## Fase 1 — MVP gratuito
- Preservar convites existentes: modalidade ausente equivale a convite tradicional. Não modificar cobrança atual.
- Estúdio: modalidade, capacidade inteira positiva, janela de inscrição, prévia e publicação com regras existentes de plano/crédito.
- Inscrição autenticada, emissão individual, cancelamento e capacidade controlada atomicamente no MongoDB. Idempotência por solicitação; impedir excesso de capacidade sob concorrência.
- QR com token aleatório criptograficamente seguro, sem dados pessoais; armazenar hash e restringir leitura ao titular. Check-in atômico, vinculado ao evento, autorizado para organizador ou colaborador com permissão específica. Registrar auditoria e impedir reutilização.
- Dashboard convidado: ingressos e status; organizador: inscritos, capacidade, check-in e scanner com alternativa manual. E-mail com identidade ConvitePlus, sem depender do envio para concluir inscrição.
- Manter funcionalidade desativada por padrão até validação; nenhuma migração destrutiva.

## Critérios de aceite
- Build, TypeScript, testes de regressão de cobrança e convites tradicionais.
- Testes de concorrência para última vaga e dupla leitura, autorização entre eventos e contas, cancelamento, expiração, idempotência e falhas de e-mail.
- Testes mobile iOS Safari e Android, desktop, acessibilidade e câmera indisponível.
- Preview validado antes de merge; não publicar automaticamente.

## Fases futuras
2. Ingressos pagos: validar Mercado Pago marketplace/split, OAuth, taxas, estornos, chargebacks e obrigações fiscais; pedidos e ledger separados dos planos/créditos. Não ativar cobranças até aprovação.
3. Lotes, cupons, relatórios e colaboradores.
4. Descoberta pública opt-in; eventos privados nunca indexados por padrão.

Este documento é planejamento inicial, não comprovação de implementação ou testes.
