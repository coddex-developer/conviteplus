# Carga inicial — ingresso e portaria

Escopo: teste de serviço com MongoDB replica set descartável e stubs existentes do provedor/e-mail. Instrumenta a concorrência já coberta na integração, sem enviar requisições a produção. O helper `tests/load/ticketing-gate.mjs` não abre conexões; é utilizado pelo teste de integração que valida o endereço local e cria uma base efêmera. 

- Emissão: 24 contas disputam 8 vagas. Exatamente 8 admissões e estoque coerente.
- Portaria: 16 leituras simultâneas para 8 ingressos; exatamente 8 check-ins e 8 registros usados.
- p50/p95/p99 por operação, incluindo rejeições; percentil nearest-rank. Taxa terminal de WriteConflict e, quando exposta pelo servidor, diferença do contador global de conflitos dividida por tentativas (pode exceder 1 devido a retries).
- Artefato `conviteplus-ticketing-load` publicado antes do Playwright. Nenhum token, identificador de cliente, URI ou mensagem de erro entra no relatório.
- Sem limite de latência obrigatório até obter baseline revisada. A amostra curta não comprova capacidade em produção, carga HTTP, escala horizontal nem SLA. Contador indisponível aparece como null, não zero.

O runner existente permanece intocado; migração para Vitest/tsx exige gerar e validar lockfile com acesso ao registro npm, preservando todos os casos. Não instalar dependências sem lock validado. Próximos gates: evidência revisada, carga maior e cancelamento × check-in, comparação visual e migração completa do runner. Sem alteração de runtime. Rollback: reverter apenas este commit de testes.
