# Etapa 5 — convidado, público, compra e portaria

## Leitura anterior à implementação

Base inspecionada: `865f472`. Esta auditoria registra o comportamento encontrado e o desenho de trabalho antes das alterações. As propostas de celular e desktop abaixo ainda não são evidência de execução no navegador.

O início do convidado já segue todas as páginas da API, mas coloca apresentação, telefone opcional e vínculo com Google antes dos eventos. A carteira verifica a conta no servidor, oculta códigos de ingressos indisponíveis e mostra pedidos; falta organizar esses dados por tarefa. A compra já verifica preços, evita solicitações simultâneas e reserva no servidor, com conciliação financeira separada. A lista de espera atual notifica disponibilidade sem reserva exclusiva. A portaria consome códigos online com autorização por evento e pausa após resultado inconclusivo; a leitura ainda ocorre na thread principal, sem seleção de câmera ou lanterna.

## Mapa de rotas e tarefas

| Rota | Objetivo e ação principal | Conteúdo e destino | Celular | Desktop | Estado encontrado e trabalho |
| --- | --- | --- | --- | --- | --- |
| `/` | Conhecer o produto; criar convite | Criação → `/entrar`; acesso recebido → área do convidado; dúvidas → ajuda | CTA e acesso do convidado identificáveis antes das seções comerciais | Hero e ocasiões; navegação para cada perfil | Conteúdo e SEO presentes; revisar acesso secundário e foco sem alterar convites |
| `/entrar` | Entrar como organizador | Formulário comum de e-mail/Google, destino `next` validado | Uma tarefa e retorno claro | Formulário de largura controlada | Autenticação presente; preservar contrato e revisar linguagem com a família de acesso |
| `/entrar/codigo` | Confirmar acesso do organizador | OTP e reenvio; volta ao e-mail | Campo de código, erro e reenvio próximos | Mesmo fluxo linear | Presente; não mudar limites ou prova de identidade |
| `/convidado/entrar` | Abrir conta para o convite/compra | E-mail/Google; retorno validado à seleção original | Contexto de convidado e ação única | Formulário comum | Presente; preservar seleção no `next` e ausência de pagamento no login |
| `/convidado/entrar/codigo` | Confirmar e-mail do convidado | OTP; retorno à ação iniciada | Foco/erro de código e reenvio | Mesmo fluxo linear | Presente; revisar estados com testes existentes |
| `/convidado` | Saber o próximo compromisso e o que falta fazer | Próximos eventos e respostas pendentes; carteira/conta como destinos próprios | Próximo evento, pendências, lista curta | Próximo evento e pendências lado a lado; lista por data | Parcial: métricas e ações opcionais antecedem a tarefa; reorganizar |
| `/convidado/convites` | Encontrar e revisar convites | Busca/filtros persistentes; detalhes em `/convites/[id]` | Filtros claros e linhas com data/status | Lista comparável com filtros na URL | Busca presente; falta estado de filtro/data e retorno preservado |
| `/convidado/convites/[id]` | Consultar evento e responder | Detalhes, presença, acompanhantes, presentes e calendário | Estado de resposta e ação antes dos detalhes | Resumo e informações separados por tarefa | Fluxo presente; revisar erros/foco/links sem mudar permissão |
| `/convidado/ingressos` | Retomar pedido ou apresentar ingresso | Pendências financeiras primeiro; ingressos agrupados por evento/data; histórico abaixo | Retomar pagamento, abrir código, detalhes por divulgação | Grupos de evento e resumo de pedidos | Parcial: cartões e histórico planos; agrupar e priorizar pendências |
| `/convidado/notificacoes` | Identificar atualização e abrir destino | Atualizações por evento, marcação e estado vazio | Lista legível e ação contextual | Lista com título/estado/data | Presente; revisar ação/erro/vazio e composição |
| `/convidado/conta` | Atualizar dados de contato | Perfil e preferências; segurança em destino próprio | Dados e editar perfil | Resumo de perfil sem métricas | Presente; linguagem e superfície compartilhada |
| `/convidado/conta/seguranca` | Proteger acesso e controlar dados | E-mail, vínculo Google, sessões e privacidade | Seções curtas, consequências antes de ações | Seções independentes | Sessões/privacidade presentes; explicitar ações e evitar misturar exclusão com edição de perfil |
| `/convidado/ajuda` | Encontrar orientação e acompanhar chamado | Central de ajuda e suporte autenticado | Conversa ou lista, mantendo destino | Lista e conversa | Presente; manter prova de e-mail/escopo e revisar estado de migração |
| `/ajuda` | Encontrar instruções | Busca/categoria; artigos; ajuda contextual | Busca, resultados e limpar filtro | Busca com categoria e grade de artigos | Presente; preservar filtros ao abrir/voltar do artigo |
| `/ajuda/[slug]` | Resolver dúvida | Conteúdo publicado; retorno aos resultados | Largura de leitura e retorno | Artigo com categoria e navegação | Presente; retorno atual perde filtros |
| `/ingressos` | Descobrir eventos publicados voluntariamente | Filtros na URL; detalhe público do evento | Nome/cidade e filtros secundários acessíveis | Filtros alinhados e resultados por data | Presente; melhorar datas, estado vazio, destinos e composição |
| `/ingressos/[id]` | Escolher ingressos e concluir inscrição | Seleção grátis/paga/mista; resumo; login; reserva; provedor; carteira | Resumo e CTA sem cobrir conteúdo | Seleção e resumo na mesma tarefa | Parcial: seleção comum, execução/resumo divergentes; unificar linguagem e estados sem aprovar pagamento no cliente |
| `/portaria/[id]` | Validar uma entrada com acesso delegado | Scanner, resultado online, busca assistida | Resultado grande; câmera/lanterna; alternativa manual | Leitura e consulta autorizada | Presente; acrescentar detalhes do resultado e controles de câmera |
| `/organizador/eventos/[id]/portaria` | Operar entrada dentro do evento | Mesmo componente e permissões da portaria | Mesma operação; volta ao contexto | Resultado/consulta em duas áreas | Presente; compartilhar UX sem alterar autorização |
| `/convite/[id]` e `/convite/[id]/codigo` | Consultar convite personalizado e confirmar presença | Renderer e dados de design preservados; estados de RSVP/OTP e links existentes | Foco e mensagens junto da ação | Mesma ilha visual | Contrato congelado: não editar renderer, opções, dados de design, máscaras ou referências visuais |

As páginas de carregamento, erro e não encontrado do convidado fazem parte da revisão: explicar o estado e oferecer retorno ou nova tentativa, sem afirmar cancelamento, pagamento ou confirmação antes da resposta do servidor.

## Separação entre apresentação e domínio

- **UX:** início/convites, carteira por evento/data, pedidos pendentes, linguagem da conta e ajuda, seleção/resumo da compra, estados e controles da portaria. Usa `AppPage`, `AppSurface` e controles já existentes.
- **Domínio da portaria:** resposta autorizada com titular, lote, número, horário e responsável pela entrada anterior. Manter consumo atômico, sigilo fora do evento, auditoria e recusa de duplicidade. Commit próprio, sem endpoint novo.
- **Domínio de fila:** ainda requer oferta temporária com validade do servidor, expiração, avanço atômico, idempotência e recuperação. A interface não tratará a notificação atual como reserva. Implementação e evidência separadas.
- **Execução operacional:** documentar estratégia e sinais de atraso/dead letter sem dados pessoais; não ativar produção ou enviar mensagens/cobranças reais. PWA e metas de desempenho/hardware em condições reais permanecem na etapa 6.

## Verificação prevista

Testes de ordenação/filtros e decisões de apresentação; regressões do checkout e portaria; leitura de bytes/fluxos existentes; TypeScript e lint; navegador Chromium com dados sintéticos para celular/desktop e claro/escuro, teclado e axe. MongoDB real, WebKit e testes de câmera física não estão disponíveis localmente; a CI e homologação correspondente devem fornecer essas evidências, sem simular aprovação.
