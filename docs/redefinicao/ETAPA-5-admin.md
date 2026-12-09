# Etapa 5 — administração

## Auditoria antes da implementação

Base `865f472`. Revisão das 37 páginas administrativas e de seus componentes, consultas e destinos. A fundação visual, o shell por grupos, MFA, permissões, o piloto de visão geral e os contratos financeiros já existem. Esta frente completa os caminhos operacionais sem criar aprovação de pagamentos, ativar serviços ou mudar convites publicados.

### Mapa de tarefas e destinos

Na coluna de composição, **lista** significa resumo e ação por linha no celular, com filtros antes do conteúdo; no desktop, tabela ou lista comparável. **formulário** significa uma coluna no celular e agrupamento por assunto no desktop. **diagnóstico** significa estado, última consulta e próxima ação primeiro; dados detalhados depois. “Existente” registra a capacidade observada, não uma aprovação visual automática.

| Rota | Objetivo e ação principal | Conteúdo e destino | Composição | Estado inicial / complemento |
| --- | --- | --- | --- | --- |
| `/admin` | Escolher a próxima pendência | Receita → relatório; ocorrências → operação | Resumo em coluna / prioridade e resumo lado a lado | Parcial: só mediação, suporte e e-mail incerto; acrescentar caixa completa |
| `/admin/pendencias` | Triar solicitações, pedidos, reembolsos e filas | Destinos operacionais com filtros e âncoras | Lista, contagem e ação explícita | Necessário: consulta agregada limitada, indisponível distinto de zero |
| `/admin/organizadores` | Encontrar e administrar conta | Perfil do organizador, criação em diálogo | Lista | Existente: busca, filtros e paginação; preservar retorno |
| `/admin/organizadores/[id]` | Consultar acesso e direitos, editar conta | Conta; plano e créditos por organização | Resumo / seções | Parcial: retorno perde filtros |
| `/admin/convidados` | Encontrar conta de convidado | Perfil, criação | Lista | Existente: busca e filtros; preservar retorno |
| `/admin/convidados/[id]` | Consultar participação e gerenciar acesso | Respostas e solicitações; conta | Resumo / seções | Parcial: retorno perde filtros |
| `/admin/eventos` | Localizar e gerenciar evento | Detalhe, criação, flags gerais | Lista | Existente: filtros; explicitar efeitos das flags |
| `/admin/eventos/[id]` | Gerenciar convidados e evento | Aviso, impressão, modelos | Resumo e tarefas | Existente: manter ações e escopo de evento |
| `/admin/eventos/[id]/aviso` | Enviar aviso autorizado | Editor e histórico do evento | Formulário | Existente: não alterar destinatários/regras |
| `/admin/eventos/[id]/imprimir` | Imprimir lista de participantes | Lista pronta para impressão | Documento | Existente: preservar formato de impressão |
| `/admin/eventos/[id]/modelos` | Escolher apresentação do convite | Catálogo e retorno ao evento | Grade responsiva | Existente: preservar modelos publicados |
| `/admin/planos` | Administrar oferta e créditos | Edição, disponibilidade, custo | Grade de ofertas / formulários | Existente: separar modalidade e manter confirmação |
| `/admin/assinaturas` | Consultar e gerenciar benefício | Filtros por organização e modalidade | Lista | Existente: manter nonce, MFA e contrato financeiro |
| `/admin/pagamentos` | Consultar recebimentos e conciliação | Histórico; registro/consulta em diálogos | Lista | Existente: tornar destino da pendência explícito |
| `/admin/pagamentos/relatorio` | Consultar receita real por período | Histórico de pagamentos | Indicadores / detalhe mensal | Existente: manter conciliação e estornos separados |
| `/admin/ingressos` | Operar inscrições e vendas de ingressos | Saúde, pedidos, reembolsos, filas, portaria | Diagnóstico / listas | Parcial: conteúdo longo, sem filtros de pedidos e âncoras de operação |
| `/admin/automacoes` | Conferir e configurar envios | Histórico filtrado; catálogo; funil | Lista / seções | Existente: adicionar destino de fila e falhas; distinguir aceitação de entrega |
| `/admin/notificacoes` | Consultar solicitações e alterações | Detalhe; decisão autorizada | Lista | Existente: destino da caixa de pendências |
| `/admin/notificacoes/historico/[type]/[id]` | Examinar solicitação/alteração | Histórico; evento | Detalhe | Existente: leitura separada de decisão |
| `/admin/notificacoes/emails` | Conferir histórico de e-mails de evento | Histórico e configurações SMTP | Lista | Existente: manter comunicação de estado fiel |
| `/admin/suporte` | Responder chamados | Inbox por situação; conversa | Lista / conversa | Existente: adicionar contexto de operação sem alterar componente compartilhado |
| `/admin/documentacao` | Criar e editar ajuda | Artigos, publicação e central pública | Lista | Parcial: falta busca/filtro de estado |
| `/admin/marketing` | Configurar divulgação | Provedores, campanhas, audiência | Seções | Existente: receita permanece no Financeiro |
| `/admin/marketing/[provider]` | Configurar e testar integração | Configuração do provedor | Formulário | Existente: preservar teste e feedback |
| `/admin/marketing/audiencia` | Analisar aquisição por período | Métricas de audiência | Indicadores / detalhes | Existente: não misturar receita com aquisição |
| `/admin/saude` | Verificar banco e orientar diagnóstico | Última leitura, dados e prontidão | Diagnóstico | Parcial: leitura antiga fica verde após falha; gráficos sem tabela alternativa |
| `/admin/prontidao` | Conferir segurança e operação | Auditoria e configurações | Diagnóstico | Existente: manter limites de verificação explícitos |
| `/admin/logs` | Investigar ações auditadas | Ação, papel, motivo e recurso | Lista | Parcial: últimos 100 sem filtros/paginação |
| `/admin/webhooks` | Conferir notificações assinadas | Estado, ambiente e configuração | Lista | Parcial: últimos 50 sem filtros/paginação |
| `/admin/configuracoes` | Encontrar configuração por assunto | Plataforma, integrações, comunicação e conta | Lista / grade por categoria | Existente: expandir atalhos e dependências sem duplicar formulários |
| `/admin/configuracoes/email` | Configurar SMTP e tipos de comunicação | Teste, remetente e flags | Formulário | Parcial: mostrar dependência SMTP antes de ativação |
| `/admin/configuracoes/oauth` | Configurar login com Google | Revisões, teste e ativação | Formulário | Existente: manter revisão testada como requisito |
| `/admin/configuracoes/integracoes` | Configurar armazenamento | Cloudinary e teste | Formulário | Existente: sem migração de provedor |
| `/admin/configuracoes/mercado-pago` | Configurar pagamentos | Ambiente, credenciais e webhook | Formulário | Existente: manter MFA e separação teste/produção |
| `/admin/configuracoes/ingressos` | Configurar módulo por ambiente | Flags, credenciais e comissão | Formulário | Parcial: explicitar dependências e bloqueios de recursos |
| `/admin/configuracoes/identidade-visual` | Atualizar marca da plataforma | Upload e prévia | Formulário | Existente: preservar identidade dos convites |
| `/admin/configuracoes/perfil` | Atualizar dados administrativos | Identidade e contato | Formulário | Existente: preservar credenciais fora deste formulário |
| `/admin/entrar` | Autenticar com senha e segundo fator | Login, cadastro/recuperação MFA | Formulário | Existente: manter fluxo e contrato de segurança |

## Decisões de implementação

- A caixa de pendências usa estados já persistidos e limites explícitos; consulta indisponível nunca vira zero. Os detalhes continuam nos destinos existentes, sem ações financeiras duplicadas.
- Listas mantêm busca, filtros e paginação na URL. O retorno ao diretório aceita somente caminhos locais da própria lista.
- Saúde separa última leitura bem-sucedida de consulta atual e oferece valores textuais dos gráficos. Não afirma disponibilidade de infraestrutura externa.
- Dependências de flags refletem os mesmos pré-requisitos do backend. Exibir bloqueio não substitui autorização, MFA nem validação no servidor.
- Alterações de consulta ficam separadas das composições visuais quando possível. Nenhuma API nova é necessária.

## Evidências

### Implementação concluída nesta frente

- Nova página de pendências com nove filas reais: mediação, conciliação, reembolsos, revisão financeira de ingressos, chamados, e-mails incertos, falhas, agendamentos e comunicação de ingressos. Cada consulta limita a contagem e o tempo; acima do limite aparece `1.000+`. Falha de consulta aparece como indisponibilidade, sem ser confundida com ausência de trabalho. Ambientes e sobreposição entre filas ficam explícitos.
- Busca, filtros, indicadores removíveis e paginação nos destinos operacionais; pedidos de ingressos têm filtros por fila, estado e identificador, e paginação por cursor. Diretórios preservam a URL de origem no detalhe, aceitando somente retorno à própria lista.
- Configurações agrupadas por assunto, com dependências de SMTP e ingressos visíveis antes da ativação. Os bloqueios correspondem às regras existentes do servidor e não impedem desativar um recurso.
- Saúde diferencia consulta atual de leitura anterior, cancela requisições substituídas, informa a data em São Paulo, permite recuperação e oferece uma tabela dos valores representados nos gráficos.
- Suporte, documentação, auditoria, webhooks e prontidão têm destinos e composição consistentes com a fundação existente. Nenhuma API, biblioteca, permissão ou regra financeira foi adicionada nesta frente.

### Verificação local

- TypeScript, ESLint dos arquivos alterados e `git diff --check` aprovados.
- 23 testes em cinco arquivos aprovados: experiência administrativa, navegação, contratos de API administrativa, suspensão de contas e limites de features. Incluem indisponibilidade parcial, limite de contagens, separação de ambientes, retorno seguro e dependências de ativação.
- Auditorias de fronteiras de features e controles de formulário aprovadas.
- Quatro capturas Chromium de renderização isolada dos componentes reais, a 320 e 1440 pixels, claro e escuro: nenhuma violação axe e nenhum transbordamento horizontal. Os dados dessa prévia são sintéticos, exclusivamente para apresentação; ela não substitui uma jornada Next com banco. Capturas e relatório estão em `phase-evidence/phase5-admin/` no workspace de evidências.
- Oito casos Playwright registrados nos projetos desktop e mobile WebKit. Cobrem destinos reais da caixa, filtros persistidos, retorno à busca, saúde com falha e recuperação, e sete páginas operacionais/configurações nos dois temas, com axe e capturas. A suíte usa as fixtures isoladas já existentes.

### Correção de acessibilidade após a CI

A jornada de ingressos com a fila de reembolsos selecionada revelou `label-content-name-mismatch`: o indicador mostrava “Fila: Reembolsos solicitados”, enquanto o nome acessível dizia apenas “Remover filtro Fila”. O botão agora usa o próprio texto visível na composição de seu nome, com o prefixo de ação para leitores de tela e o símbolo de remoção decorativo. A alteração vale para todos os filtros administrativos.

O defeito foi reproduzido no componente real em Chromium, a 320 e 1440 pixels e nos dois temas; depois da correção, as quatro combinações passam no axe e na busca pelo nome acessível completo. TypeScript, ESLint, os 23 testes focados e `git diff --check` passam novamente. A jornada integrada mantém as mesmas páginas, temas, navegadores e regras axe, acrescenta asserções do nome completo dos filtros e informa os seletores e o HTML dos nós quando há uma violação. A confirmação integrada de desktop/WebKit depende da nova execução da CI.

### Limites da evidência

MongoDB e WebKit locais indisponíveis; a CI com banco descartável e ambos os navegadores será a autoridade para os oito casos integrados. As 37 páginas existentes foram mapeadas e revisadas no código; não se afirma execução visual local de todas elas. Não houve pesquisa com participantes nem validação de infraestrutura de produção.
