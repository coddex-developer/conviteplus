# Operação administrativa e cadeia de dependências

## Prontidão e auditoria

`/admin/prontidao` é uma página somente leitura protegida pela sessão administrativa com MFA. Mostra presença das configurações exigidas sem seus valores, MFA cadastrado, últimos eventos de autenticação, recusas repetidas na portaria e fila de remoção de fotos. A página não declara que firewall, backups, branch protection ou contas de provedores foram configurados fora do repositório.

O modelo `AuditLogDB` bloqueia atualizações, substituições e exclusões pela API do modelo, além de impedir alterações de documentos existentes por `save`. Ações críticas persistem recibos na mesma transação dos efeitos locais, quando cabível. O teste Mongo tenta atualizar e apagar o recibo e confirma sua preservação. Imutabilidade no código não impede um operador com privilégios diretos no banco: em produção, usar credencial de aplicação com privilégio mínimo e destino de auditoria/backups independente administrado fora da aplicação.

## Restrição de acesso administrativo

A camada de infraestrutura pode restringir `/admin` e APIs administrativas por IP fixo, VPN ou gateway de identidade; manter as rotas públicas de convidados, OAuth, callbacks, webhooks e portaria fora de uma regra administrativa abrangente. Testar o fluxo em preview, incluindo a recuperação, antes de aplicar regra de firewall. IP de cabeçalho enviado pelo cliente não é evidência de origem confiável. O limitador usa a informação confiável do provedor quando disponível e bucket conservador quando não disponível.

Este trabalho não modifica regras Vercel/GitHub, DNS, credenciais ou banco de produção. A implantação exige o processo operacional já autorizado pela equipe; nenhum merge em `master` ou deploy faz parte desta entrega.

## Recuperação administrativa

A recuperação normal usa senha e um dos dez códigos de uso único emitidos ao cadastrar MFA. Ela revoga as sessões anteriores e exige recadastro do fator. Guardar códigos fora do navegador e da aplicação. O procedimento completo está em [authentication.md](authentication.md).

Se todos os fatores e códigos forem perdidos, o responsável pela infraestrutura deve verificar a identidade fora da aplicação, registrar o incidente e obter aprovação de outro responsável antes de invalidar o fator e as sessões do administrador no banco. Isso é procedimento excepcional de operação; não existe rota pública que desative MFA. Reinscrever o fator e revisar a auditoria antes de reabrir o acesso. Não compartilhar códigos, segredos ou dumps em issues e logs.

## Chaves e rotação

Novas credenciais de integração usam AES-256-GCM, IV aleatório e envelope `v2`, derivado de `SETTINGS_ENCRYPTION_KEY` independente de `JWT_SECRET` e com pelo menos 32 bytes. Não há fallback para a chave de sessão na escrita. Leitura `v1` permanece somente para credenciais históricas; retirar `JWT_SECRET` antigo antes de recriptografar esses registros tornaria seu conteúdo ilegível. A chave também protege TOTP; alterá-la sem migrar os envelopes existentes impede autenticação.

Procedimento de rotação: inventariar os campos criptografados (configurações, revisões OAuth, vendedores e fatores MFA); obter backup restrito e verificável; preparar migração isolada que leia com a chave anterior e grave todos os envelopes com a nova, sem imprimir plaintext; validar ida e volta em cópia sintética; coordenar a troca atômica dos registros e do ambiente; revogar sessões administrativas e revisar o login. Conservar o material antigo no cofre somente pelo período de rollback aprovado e apagá-lo depois. Não executar essa sequência automaticamente em produção.

Segredos HMAC de webhook e credenciais de provedores têm ciclos próprios: criar no provedor, configurar ambiente/registro correspondente, testar notificação assinada e conciliação no sandbox e só então revogar o antigo. Nunca interpretar autenticação do webhook como confirmação financeira; consultar e conferir o recurso no provedor.

## Dependências e automação

As dependências diretas estão fixadas em versões exatas resolvidas no lockfile. `npm ci` valida sua coerência. Sharp, já usado transitivamente, passa a dependência explícita para decodificação/regravação de imagens; sua versão é a mesma disponível no lockfile, sem upgrade oportunista. Os workflows fixam ações de terceiros por SHA e desabilitam persistência de credenciais do checkout.

Dependabot agenda revisão semanal, espera sete dias para atualizações comuns e quatorze para versões major. Correções de segurança urgentes podem ser avaliadas antes por PR específico, com changelog, impacto e testes; cooldown não é justificativa para manter uma vulnerabilidade explorável. `npm audit --audit-level=high`, CodeQL e Gitleaks verificam dependências, código e histórico Git. Gitleaks é compilado de commit fixo, inclui regras padrão e gera relatórios integralmente redigidos. Exceções devem apontar somente valores sintéticos comprovados ou arquivos gerados; não ignorar toda a pasta de testes nem esconder detecções reais.

As proteções de branch/revisão e o secret scanning nativo do provedor devem ser conferidos pelo administrador do repositório. O workflow local é evidência de varredura; não comprova a ativação de um produto externo.

A primeira varredura examinou 796 commits e identificou seis ocorrências. A revisão individual dos arquivos e seus commits confirmou constantes literais de fixtures (MFA, cron e QStash), sem ligação com credenciais reais. A exceção combina, com condição AND, o valor exato, o arquivo de teste específico e a regra generic-api-key; valores diferentes nesses arquivos e o mesmo valor em arquivos de aplicação continuam sujeitos à verificação. O histórico não foi reescrito nem excluído da varredura.
