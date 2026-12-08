# Baseline dos painéis e desempenho — Etapa 0

Incremento de testes, sem alterações de runtime. Os três painéis usam sessões reais lidas pelos guards existentes, com contas sintéticas no Mongo descartável. Nenhum login de produção ou envio de mensagens é necessário.

- Capturas autenticadas das três visões gerais em Chromium e WebKit, tema claro e classe dark sintética.
- Entrada de criação do organizador, carteira de ingressos do convidado.
- Redirecionamento anônimo e API de evento negada entre organizações e papéis.
- Diagnóstico axe WCAG 2.0/2.1 e geometria nos painéis. Não é gate de conformidade até avaliar as violações; os testes axe já existentes permanecem obrigatórios.
- LCP/CLS quando suportados, TTFB, DOMContentLoaded e transferência local de JavaScript em home, convite e listagem de ingressos. Uma navegação local sem throttling não prova as metas 4G nem INP; não substituir Lighthouse/analyzer/carga.
- Artefato conviteplus-panel-performance. Sessões e dados inteiramente fictícios; seed recusa base não local. Timeout do job ampliado de 20 para 35 minutos para cobrir novos cenários.

Pendências: revisão das capturas iniciais, snapshots versionados comparáveis, todos os subpainéis e portaria, casos de ausência de dados, tema real, jornadas completas, migração de runner, baseline 4G/bundle/analyzer e carga. Não alterar interface ou dados de produção nesta etapa. Reverter o commit para desfazer este incremento.
