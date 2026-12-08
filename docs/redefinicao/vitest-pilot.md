# Etapa 0 — piloto Vitest

Acesso ao registry npm indisponível no ambiente de edição (EAI_AGAIN). Não inventar lockfile nem trocar o runner atual sem evidência.

O workflow Vitest migration pilot gera um lock candidato num checkout descartável, instala, audita dependências e executa quatro casos equivalentes aos testes existentes de deadline-clock e google-tag-queue. Usa Vitest 5.1.2 fixado, Node 22 atualizado (mínimo 22.12 conforme documentação https://vitest.dev/guide/). Nenhuma alteração permanente em package.json ou package-lock.json nesta entrega. Não usa segredos ou dados de clientes.

Os testes node:test e os gates MongoDB/Playwright continuam ativos. O piloto utiliza importação direta dos módulos TypeScript e não substitui integração nem testes de navegador. O job exige exatamente quatro casos aprovados e publica os arquivos candidatos somente após sucesso. Antes de adotar o lock, revisar o diff de dependências e a auditoria, verificar a instalação com npm ci, rodar todo o conjunto antigo e migrar os outros casos preservando assertivas e isolamento. Se falhar, corrigir a causa sem remover a cobertura anterior.

Rollback: reverter o commit do piloto. A migração completa e a aprovação do gate de saída continuam pendentes.
