# B1 — Inventário de 86 páginas, baseline verificada

Fonte: artefato conviteplus-ui-audit (16171892304), [run 48069399099](https://github.com/coddex-developer/conviteplus/actions/runs/48069399099), merge de teste 44c5b75c6878efb78a87cdfa4370c3b6c8d88866. A listagem foi confrontada com a árvore do commit 5ce45be: todas as 86 rotas coincidem.

Sinais **diretos** observados pelo scanner: — significa não detectado no arquivo da página, não ausência no produto. H = PageHeader; L = loading; V = vazio; E = erro; C = confirmação; R = controles HTML crus; G = legado. Paginação e tabela também são sinais léxicos. Os arquétipos são propostas de organização, não verificação dos componentes filhos. Antes de migrar uma rota, revisar seus componentes delegados, layouts, estados, responsividade e exceções invite-scope. Nenhuma coluna representa aprovação de acessibilidade.

| Rota | Arquétipo proposto | H | L | V | E | C | R | G | Paginação | Tabela |
|---|---|---|---|---|---|---|---|---|---|---|
| `/admin/assinaturas` | financeiro | sim | — | — | — | — | — | sim | cursor | sim |
| `/admin/automacoes` | configuração | sim | sim | sim | — | — | — | sim | — | sim |
| `/admin/configuracoes/email` | configuração | sim | — | — | — | — | — | sim | — | — |
| `/admin/configuracoes/identidade-visual` | configuração | sim | — | — | — | — | — | sim | — | — |
| `/admin/configuracoes/ingressos` | configuração | sim | sim | — | — | — | — | sim | — | — |
| `/admin/configuracoes/integracoes` | configuração | sim | — | — | — | — | — | sim | — | — |
| `/admin/configuracoes/mercado-pago` | configuração | sim | sim | — | — | — | — | sim | — | — |
| `/admin/configuracoes/oauth` | configuração | sim | — | — | — | — | — | sim | — | — |
| `/admin/configuracoes` | configuração | sim | — | — | — | — | — | sim | — | — |
| `/admin/configuracoes/perfil` | configuração | sim | — | — | — | — | — | sim | — | — |
| `/admin/convidados/[id]` | detalhe | sim | — | sim | — | — | — | sim | — | — |
| `/admin/convidados` | lista | — | — | — | — | — | — | — | offset | — |
| `/admin/documentacao` | conteúdo | sim | — | — | — | — | — | sim | — | — |
| `/admin/eventos/[id]/aviso` | formulário | — | sim | — | — | — | — | — | — | — |
| `/admin/eventos/[id]/imprimir` | impressão | — | sim | — | — | — | — | — | — | — |
| `/admin/eventos/[id]/modelos` | lista | — | sim | — | — | — | — | — | — | — |
| `/admin/eventos/[id]` | detalhe | — | sim | — | — | — | — | — | — | — |
| `/admin/eventos` | lista | — | sim | — | — | — | — | — | cursor | — |
| `/admin/ingressos` | lista | sim | sim | — | — | — | — | sim | — | sim |
| `/admin/logs` | lista | sim | — | sim | — | — | — | sim | — | — |
| `/admin/marketing/[provider]` | detalhe | sim | sim | — | — | — | — | sim | — | — |
| `/admin/marketing` | lista | sim | sim | — | — | — | — | sim | — | — |
| `/admin/notificacoes/emails` | configuração | — | sim | — | — | — | — | — | — | — |
| `/admin/notificacoes/historico/[type]/[id]` | fila | — | sim | — | — | — | — | — | — | — |
| `/admin/notificacoes` | fila | — | sim | — | — | — | — | — | — | — |
| `/admin/organizadores/[id]` | detalhe | sim | — | — | — | — | — | sim | — | — |
| `/admin/organizadores` | lista | — | — | — | — | — | — | — | offset | — |
| `/admin/pagamentos` | financeiro | sim | — | — | — | — | — | sim | — | — |
| `/admin` | dashboard | sim | sim | — | — | — | — | sim | — | — |
| `/admin/planos` | lista | sim | — | sim | — | — | — | sim | — | — |
| `/admin/saude` | dashboard | — | — | — | — | — | — | — | — | — |
| `/admin/suporte` | fila | — | — | — | — | — | — | — | — | — |
| `/admin/webhooks` | lista | sim | — | sim | — | — | — | sim | — | — |
| `/admin/entrar` | autenticação | — | sim | — | — | — | — | — | — | — |
| `/ajuda/[slug]` | detalhe | — | sim | — | — | — | — | — | — | — |
| `/ajuda` | conteúdo | — | sim | — | — | — | — | — | — | — |
| `/conta/suspensa` | estado de erro | — | sim | — | — | — | — | — | — | — |
| `/convidado/conta` | configuração | — | — | — | — | — | — | — | — | — |
| `/convidado/conta/seguranca` | configuração | — | — | — | — | — | — | — | — | — |
| `/convidado/convites/[id]` | detalhe | — | sim | — | — | — | — | — | — | — |
| `/convidado/convites` | lista | — | sim | — | — | — | — | — | — | — |
| `/convidado/ingressos` | lista | — | sim | — | — | — | — | — | cursor | — |
| `/convidado/notificacoes` | fila | sim | — | — | — | — | — | — | — | — |
| `/convidado` | dashboard | — | sim | — | — | — | — | — | — | — |
| `/convidado/ajuda` | conteúdo | sim | sim | — | — | — | — | — | — | — |
| `/convidado/entrar/codigo` | autenticação | — | sim | — | — | — | — | — | — | — |
| `/convidado/entrar` | autenticação | — | sim | — | — | — | — | — | — | — |
| `/convite/[id]/codigo` | autenticação | — | sim | — | — | — | — | — | — | — |
| `/convite/[id]` | experiência pública/prévia | — | sim | — | — | — | — | — | — | — |
| `/e/[eventSlug]` | experiência pública/prévia | — | sim | — | — | — | — | — | — | — |
| `/entrar/codigo` | autenticação | — | sim | — | — | — | — | — | — | — |
| `/entrar` | autenticação | — | sim | — | — | — | — | — | — | — |
| `/ingressos/[id]` | experiência pública/prévia | — | sim | — | — | — | — | — | — | — |
| `/ingressos` | lista | — | sim | — | — | — | sim | — | — | — |
| `/marketing-teste/[provider]` | detalhe | — | sim | — | — | — | — | — | — | — |
| `/organizador/ajuda` | conteúdo | — | — | — | — | — | — | — | — | — |
| `/organizador/assinatura/ofertas` | financeiro | — | sim | — | — | — | — | — | — | — |
| `/organizador/assinatura/pagamentos` | financeiro | sim | sim | — | — | — | — | sim | — | — |
| `/organizador/assinatura` | financeiro | — | sim | — | — | — | — | — | — | — |
| `/organizador/checkout/[orderId]` | financeiro | — | — | — | — | — | — | — | — | — |
| `/organizador/conta/dados` | configuração | sim | sim | — | — | — | — | — | — | — |
| `/organizador/conta` | configuração | — | sim | — | — | — | — | — | — | — |
| `/organizador/conta/seguranca` | configuração | sim | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/aviso` | formulário | — | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/confirmacoes` | lista | sim | — | sim | — | — | — | — | — | — |
| `/organizador/eventos/[id]/convidados` | lista | sim | — | sim | — | — | — | — | — | — |
| `/organizador/eventos/[id]/editar` | formulário | — | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/emails` | configuração | sim | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/imprimir` | impressão | — | — | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/ingressos` | detalhe | — | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/ingressos/participantes` | lista | — | sim | — | — | — | sim | — | — | sim |
| `/organizador/eventos/[id]/modelos` | lista | — | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]` | detalhe | — | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/personalizar` | redirect para editor | — | — | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/portaria` | operação | — | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/presentes` | lista | sim | sim | — | — | — | — | — | — | — |
| `/organizador/eventos/[id]/visualizar` | prévia privada de rascunho / redirecionamento do publicado | sim | — | — | — | — | — | — | — | — |
| `/organizador/eventos/novo` | formulário | sim | sim | — | — | — | — | — | — | — |
| `/organizador/eventos` | lista | — | sim | — | — | — | — | — | — | — |
| `/organizador/ingressos/recebimentos` | financeiro | — | sim | — | — | — | — | — | — | — |
| `/organizador/notificacoes` | fila | sim | — | sim | — | — | — | — | — | — |
| `/organizador` | dashboard | — | sim | — | — | — | — | — | — | — |
| `/` | home pública | — | — | — | — | — | — | — | — | — |
| `/portaria/[id]` | operação | — | sim | — | — | — | — | — | — | — |
| `/presenca` | conteúdo | — | — | — | — | — | — | — | — | — |
| `/privacidade` | conteúdo | — | — | — | — | — | — | — | — | — |

## Prioridades de revisão

1. Ingressos: estúdio, lotes, participantes, portaria e página pública.
2. Organizador: evento, estúdio, lista e assinatura.
3. Convidado: carteira, convites, conta e notificações.
4. Admin: navegação, tabelas, indicadores, configurações.
5. Público: home, autenticação, ajuda, convites com escopo de estilo protegido.

A revisão visual completa e a verificação por componente filho ainda são pendências. A coleta não autoriza mudança de runtime.
