# Gestão administrativa de contas, penalidades e reembolsos

Status: desenvolvimento iniciado; não habilitar operações financeiras reais antes de validar os critérios abaixo.

## Entrega 1 — proteção contra exclusão
- Remover ações de exclusão dos perfis de organizador e convidado.
- Bloquear DELETE administrativo no servidor, inclusive chamadas diretas, sem alterar exclusão de dados solicitada pelo próprio titular.
- Testar ausência de efeitos colaterais e preservar auditoria histórica.

## Entrega 2 — sessão restrita
- Autenticação por e-mail e Google para contas suspensas, com sessão exclusiva de atendimento, separada das sessões de acesso integral. Não emitir uma sessão normal nem permitir promoção automática do token restrito quando a conta for reativada.
- Dentro do painel restrito, mostrar somente card de suspensão, Falar com suporte, Acompanhar atendimento e Sair. Reutilizar formulários/chamados existentes sem pedir novo OTP se a identidade já foi validada. Revalidar suspensão e titularidade no servidor em cada chamada.
- Revogar sessões normais ao suspender; bloquear APIs, URL direta, operações financeiras e de eventos; somente reativação administrativa permite novo login integral.
- Manter e-mails, auditoria e fluxo de privacidade. Testar OTP, Google, One Tap, tentativa de escalada e acesso a chamados alheios.

## Entrega 3 — perfil administrativo
- Ações principais no cabeçalho e cards próximos de status: acesso/penalidades, créditos e assinatura por organização, pagamentos/reembolsos, eventos, atendimento e histórico.
- Convidado segue mesma experiência, sem saldo ou assinatura de organizador.
- Advertência, suspensão, reativação e restrições específicas com motivo obrigatório, estado anterior/posterior, responsável, data e auditoria. Não reativar pelo encerramento de chamado.
- Adicionar/descontar créditos somente por movimentação transacional de ledger, sem saldo negativo, duplicidade ou cruzamento de organizações. Penalidades independentes de reembolso legítimo.
- Não excluir contas. Preservar dados e procedimentos legais de privacidade.

## Entrega 4 — reembolso seguro
- Solicitação pelo histórico de pagamentos e análise no perfil administrativo/central de reembolsos.
- Diferenciar créditos avulsos, mensalidades e ingressos; manter conciliação e titularidade dos pagamentos. Reembolso integral/parcial pela transação original, quando suportado, com valor máximo calculado pelo servidor.
- Cancelamento de renovação sem reembolso mantém cobertura paga; reembolso integral encerra apenas direitos relacionados ao pagamento devolvido, observada a legislação. Créditos consumidos e reembolsos parciais exigem análise e prévia do impacto; preservar compras independentes. Não confundir saldo de créditos com dinheiro de vendas.
- Estados: solicitado, em análise, aprovado, processando, parcial, concluído, recusado, falha/resultado incerto. Só confirmar devolução após confirmação do provedor. Integrar idempotência, consulta de status, webhook, trilha e notificação.
- Separar ambientes e tipos de credenciais Mercado Pago. Não usar pagamentos reais para teste.

### Autorização reforçada obrigatória por operação (nova exigência)
A sessão administrativa atual usa senha + MFA e pode durar duas horas; isso não basta para autorizar reembolso.
1. Admin autenticado seleciona compra, valor e motivo; servidor calcula e exibe resumo e impactos.
2. Modal de confirmação não autoriza o dinheiro. Exigir nova prova da identidade: senha administrativa e código TOTP do autenticador existente. Reutilizar verificação de credenciais e MFA do servidor, sem solicitar senhas pelo chat nem persistir/logar senha ou código.
3. Emitir autorização opaca, de uso único, curta (proposta: 5 minutos), vinculada ao administrador, à sessão vigente, operação, compra, organização, modo, valor em centavos e identificador da solicitação. Mudança de valor ou alvo exige nova autenticação.
4. Servidor deve revalidar sessão, credenciais/MFA, escopo e valor, consumir autorização atomicamente com a transição do pedido para processamento. Rejeitar prova expirada, reutilizada, de outra sessão ou transação. Limitar tentativas e bloquear por padrão em caso de indisponibilidade.
5. Chamar provedor com chave de idempotência persistida. Se resposta incerta, conciliar antes de repetir. Registrar autor, horário, motivo, valores e resultado, sem segredos.
6. Aplicar a mesma proteção para concessão/desconto manual de créditos e outras operações financeiras sensíveis. Aprovação em interface não substitui autenticação.
7. Testes: ausência de sessão, sessão antiga, senha/código inválidos, prova expirada, troca de valor/conta, replay concorrente, saldo insuficiente, duplicidade de webhook, falha de provedor e separação teste/produção.

## Gate de publicação
Build, typecheck, testes unitários, integração Mongo, testes de autenticação/isolamento e validação em ambiente de teste. Revisar política de reembolso e direito do consumidor antes de liberar regras financeiras em produção. Não executar reembolsos reais na implantação.
