# Inventário inicial de páginas

Rotas obtidas de app/**/page.tsx na revisão 72f3fa0. O objetivo indica a tarefa de referência para a revisão. As decisões de conteúdo e os testes de uso por rota ainda serão detalhados.

| Página | Área | Tarefa | Revisão |
|---|---|---|---|
| `/admin/assinaturas` | admin | Consultar assinaturas | Inventariada |
| `/admin/automacoes` | admin | Gerenciar automações | Inventariada |
| `/admin/configuracoes/email` | admin | Configurar entrega de e-mail | Inventariada |
| `/admin/configuracoes/identidade-visual` | admin | Configurar identidade visual | Inventariada |
| `/admin/configuracoes/ingressos` | admin | Configurar operação de ingressos | Inventariada |
| `/admin/configuracoes/integracoes` | admin | Gerenciar integrações | Inventariada |
| `/admin/configuracoes/mercado-pago` | admin | Configurar Mercado Pago | Inventariada |
| `/admin/configuracoes/oauth` | admin | Configurar login social | Inventariada |
| `/admin/configuracoes` | admin | Escolher categoria de ajustes | Inventariada |
| `/admin/configuracoes/perfil` | admin | Editar perfil | Inventariada |
| `/admin/convidados/[id]` | admin | Consultar conta de convidado | Inventariada |
| `/admin/convidados` | admin | Consultar convidados | Inventariada |
| `/admin/documentacao` | admin | Consultar documentação | Inventariada |
| `/admin/eventos/[id]/aviso` | admin | Preparar aviso aos destinatários | Inventariada |
| `/admin/eventos/[id]/imprimir` | admin | Imprimir a lista do evento | Inventariada |
| `/admin/eventos/[id]/modelos` | admin | Editar modelos de mensagens do evento | Inventariada |
| `/admin/eventos/[id]` | admin | Inspecionar evento | Inventariada |
| `/admin/eventos` | admin | Encontrar evento | Inventariada |
| `/admin/ingressos` | admin | Consultar ingressos | Inventariada |
| `/admin/logs` | admin | Investigar registros | Inventariada |
| `/admin/marketing/[provider]` | admin | Configurar canal de marketing | Inventariada |
| `/admin/marketing` | admin | Gerenciar canais de marketing | Inventariada |
| `/admin/notificacoes/emails` | admin | Consultar envios de e-mail | Inventariada |
| `/admin/notificacoes/historico/[type]/[id]` | admin | Consultar detalhe de notificação | Inventariada |
| `/admin/notificacoes` | admin | Consultar notificações | Inventariada |
| `/admin/organizadores/[id]` | admin | Consultar conta de organizador | Inventariada |
| `/admin/organizadores` | admin | Encontrar organizador | Inventariada |
| `/admin/pagamentos` | admin | Consultar pagamentos | Inventariada |
| `/admin` | admin | Resolver pendências da plataforma | Piloto desenhado |
| `/admin/planos` | admin | Gerenciar planos | Inventariada |
| `/admin/saude` | admin | Verificar saúde da plataforma | Inventariada |
| `/admin/suporte` | admin | Atender chamados | Inventariada |
| `/admin/webhooks` | admin | Consultar webhooks | Inventariada |
| `/admin/entrar` | admin | Entrar na conta | Inventariada |
| `/ajuda/[slug]` | Público/acesso | Ler artigo de ajuda | Inventariada |
| `/ajuda` | Público/acesso | Encontrar ajuda | Inventariada |
| `/conta/suspensa` | Público/acesso | Consultar situação da conta | Inventariada |
| `/convidado/conta` | convidado | Gerenciar conta | Inventariada |
| `/convidado/conta/seguranca` | convidado | Gerenciar segurança da conta | Inventariada |
| `/convidado/convites/[id]` | convidado | Consultar meu convite | Inventariada |
| `/convidado/convites` | convidado | Encontrar convite | Inventariada |
| `/convidado/ingressos` | convidado | Consultar ingressos | Inventariada |
| `/convidado/notificacoes` | convidado | Consultar notificações | Inventariada |
| `/convidado` | convidado | Consultar próximos eventos | Inventariada |
| `/convidado/ajuda` | convidado | Encontrar ajuda | Inventariada |
| `/convidado/entrar/codigo` | convidado | Confirmar código recebido | Inventariada |
| `/convidado/entrar` | convidado | Entrar na conta | Inventariada |
| `/convite/[id]/codigo` | Público/acesso | Confirmar código recebido | Inventariada |
| `/convite/[id]` | Público/acesso | Consultar convite e responder presença | Inventariada |
| `/e/[eventSlug]` | Público/acesso | Consultar página pública do evento | Inventariada |
| `/entrar/codigo` | Público/acesso | Confirmar código recebido | Inventariada |
| `/entrar` | Público/acesso | Entrar na conta | Inventariada |
| `/ingressos/[id]` | Público/acesso | Consultar oferta de ingressos | Inventariada |
| `/ingressos` | Público/acesso | Consultar ingressos | Inventariada |
| `/marketing-teste/[provider]` | Público/acesso | Validar configuração de marketing | Inventariada |
| `/organizador/ajuda` | organizador | Encontrar ajuda | Inventariada |
| `/organizador/assinatura/ofertas` | organizador | Escolher oferta | Inventariada |
| `/organizador/assinatura/pagamentos` | organizador | Consultar pagamentos | Inventariada |
| `/organizador/assinatura` | organizador | Gerenciar assinatura | Inventariada |
| `/organizador/checkout/[orderId]` | organizador | Consultar pedido e concluir pagamento | Inventariada |
| `/organizador/conta/dados` | organizador | Editar dados da conta | Inventariada |
| `/organizador/conta` | organizador | Gerenciar conta | Inventariada |
| `/organizador/conta/seguranca` | organizador | Gerenciar segurança da conta | Inventariada |
| `/organizador/eventos/[id]/aviso` | organizador | Preparar aviso aos destinatários | Inventariada |
| `/organizador/eventos/[id]/confirmacoes` | organizador | Consultar respostas ao convite | Inventariada |
| `/organizador/eventos/[id]/convidados` | organizador | Consultar convidados | Inventariada |
| `/organizador/eventos/[id]/editar` | organizador | Editar evento | Inventariada |
| `/organizador/eventos/[id]/emails` | organizador | Consultar envios de e-mail | Inventariada |
| `/organizador/eventos/[id]/imprimir` | organizador | Imprimir a lista do evento | Inventariada |
| `/organizador/eventos/[id]/ingressos` | organizador | Consultar ingressos | Inventariada |
| `/organizador/eventos/[id]/ingressos/participantes` | organizador | Consultar participantes | Inventariada |
| `/organizador/eventos/[id]/modelos` | organizador | Editar modelos de mensagens do evento | Inventariada |
| `/organizador/eventos/[id]` | organizador | Compartilhar convite e acompanhar respostas | Piloto desenhado |
| `/organizador/eventos/[id]/personalizar` | organizador | Abrir edição do evento | Redireciona para edição do evento |
| `/organizador/eventos/[id]/portaria` | organizador | Validar entrada | Inventariada |
| `/organizador/eventos/[id]/presentes` | organizador | Gerenciar presentes | Inventariada |
| `/organizador/eventos/[id]/visualizar` | organizador | Visualizar convite ou ingresso | Inventariada |
| `/organizador/eventos/novo` | organizador | Criar evento | Inventariada |
| `/organizador/eventos` | organizador | Encontrar evento | Inventariada |
| `/organizador/ingressos/recebimentos` | organizador | Consultar recebimentos | Inventariada |
| `/organizador/notificacoes` | organizador | Consultar notificações | Inventariada |
| `/organizador` | organizador | Consultar meus eventos e próximos passos | Inventariada |
| `/` | Público/acesso | Conhecer o produto | Inventariada |
| `/portaria/[id]` | portaria | Validar entrada | Inventariada |
| `/presenca` | Público/acesso | Acessar meus convites | Redireciona para /convidado/convites |
| `/privacidade` | Público/acesso | Consultar privacidade | Inventariada |
