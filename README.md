
## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Acesso à plataforma

Organizadores cadastrados pela administração entram em `/entrar` com um código
por e-mail. O espaço da organização reúne eventos, convidados, confirmações e
pedidos de participação. Convidados entram pela opção **Convidado** no site ou
abrem diretamente o link de convite que receberam.

## Participação assistida de convidados

O organizador pode cadastrar pessoas sem conta e registrar confirmações, acompanhantes, presentes e chegada pelo nome. Quando necessário, um convite individual permite vincular posteriormente uma conta com e-mail verificado, sem usar o telefone como autenticação. Consulte o [guia de participação assistida](docs/participacao-assistida.md) para instruções, regras de segurança e checklist de homologação.

## Atendimento

Em **Suporte**, os chamados têm histórico de mensagens e podem ser resolvidos
pela equipe. A conversa fecha após dois minutos sem mensagens. Reabrir a
conversa inicia um novo período e mantém o histórico do chamado.

O chat usa WebSockets na Vercel com Fluid Compute e change streams do MongoDB
em replica set. No `next dev` e durante uma reconexão, a interface continua
consultando as atualizações pela API.

Os avisos de novos chamados e mensagens aparecem no sino. O envio por e-mail
usa o SMTP já configurado e inclui um botão que retorna ao chamado após o
login. Defina `SUPPORT_ADMIN_EMAIL` para escolher a caixa da equipe e
`PUBLIC_APP_URL` para indicar o endereço público dos links.

## Painel administrativo

Configure no `.env.local` as variáveis `MONGODB_URI`, `ADMIN_USERNAME`,
`ADMIN_PASSWORD` e `JWT_SECRET`. O segredo JWT deve ter pelo menos 32 bytes;
gere um valor aleatório e mantenha-o fora do controle de versão. Acesse
`/admin/entrar` para entrar. Se já estiver autenticado, essa rota redireciona para
`/admin`; o dashboard também exige sessão válida no servidor. A autenticação
usa `/api/auth`, e a listagem protegida do painel usa `/api/dashboard/events`.
A sessão administrativa usa um cookie HttpOnly com validade de oito horas. O
usuário e a senha do painel são definidos pelo responsável pela implantação,
não por um cadastro público.

No painel é possível criar, editar e excluir eventos, copiar o link de convite e
consultar as respostas. O convite fica disponível em `/convite/[id]`. Ao
responder por um link de convite, o convidado recebe uma sessão em cookie HttpOnly por
8 horas e é direcionado ao `/convidado`. A rota antiga `/presenca`
redireciona para a nova área autenticada.

O acesso Google dos convidados é opcional e pode ser ativado nas configurações
administrativas. Informe as credenciais e a URL pública na tela OAuth do
dashboard; a URL é preenchida inicialmente com o domínio atual e salva no banco.
O Client Secret é criptografado usando uma chave derivada de `JWT_SECRET`.
Também é possível configurar `GOOGLE_OAUTH_CLIENT_ID`,
`GOOGLE_OAUTH_CLIENT_SECRET` e, como alternativa à URL salva no painel,
`PUBLIC_APP_URL` no ambiente. Cadastre
`https://seu-dominio.example/api/guest/auth/google/callback` como URI de
redirecionamento autorizada no Google Cloud Console, substituindo pelo domínio
salvo no painel ou definido em `PUBLIC_APP_URL`.
O convite também usa Google One Tap oficial quando o navegador permitir. Ele
consome o mesmo Client ID e valida o token no servidor antes de criar a sessão;
o botão **Continuar com Google** permanece disponível como alternativa.

Convidados entram com um código por e-mail ou com o Google, quando disponível.
O telefone é opcional e serve como contato. As solicitações do catálogo aparecem
no painel administrativo.

O link de convite permite consultar o evento e responder sem aprovação do
catálogo. Use o link completo enviado pelo organizador e confirme seu e-mail
quando solicitado.

Eventos do catálogo público têm uma página detalhada. A solicitação para
participar exige conta autenticada, aparece no sino do dashboard administrativo
e só cria uma entrada pendente na lista após aprovação do organizador. Os links
diretos de convite continuam permitindo resposta sem aprovação do catálogo.

O dashboard administrativo tem uma área de configurações para o perfil,
notificações internas e Google OAuth 2.0. Depois de salvar o Client ID e o
Client Secret, a tela informa se o OAuth está ativo ou desativado. Salvar não
valida as credenciais no Google: confirme a integração concluindo um login de
teste na área do convidado. Falhas de autenticação indicam os itens de
configuração que devem ser conferidos. As credenciais salvas no painel podem
ser removidas por lá. O login administrativo permanece independente da
configuração do Google OAuth.

As credenciais do Cloudinary ficam na aba exclusiva
**Configurações > Cloudinary**. Para permitir o envio
de imagens de eventos do dispositivo, informe Cloud name, API Key e API Secret.
O API Secret é criptografado no banco com uma chave derivada de `JWT_SECRET` e
nunca é devolvido ao navegador. Também é possível configurar
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` e `CLOUDINARY_API_SECRET` no
ambiente como fallback. O endpoint de upload exige sessão administrativa e
gera uma assinatura temporária no servidor; o arquivo (JPG, PNG ou WebP de até
5 MB) só é enviado do navegador ao Cloudinary depois que o administrador salva
o evento, sem atravessar o limite de tamanho das funções da Vercel. Ao salvar
as credenciais no painel, o servidor
valida a conexão com o Cloudinary; envie também uma imagem de teste para
confirmar o fluxo completo de upload. Se o upload retornar `forbidden` ou
`missing permissions (actions=["create"])`, a API Key está sem permissão para
criar uploads nesse ambiente: peça ao administrador da conta Cloudinary para
liberar a permissão de upload/criação ou informe uma API Key/Secret autorizada.
O editor do organizador usa o endpoint autenticado
`/api/organizador/uploads/image`, com a mesma assinatura server-side, limite de
5 MB e formatos JPG, PNG e WebP.
Ao excluir um evento, o servidor também solicita ao Cloudinary a remoção da
imagem do evento. A API Key precisa ter permissão de exclusão; se o Cloudinary
recusar, o evento permanece cadastrado para que a permissão possa ser corrigida
e a exclusão tentada novamente. Imagens que não foram enviadas pelo ConvitePlus
não são removidas.

No formulário de eventos, o local pode ser informado manualmente ou buscado
nas sugestões do Google Maps. Para ativar a busca, habilite **Places API
(New)** no Google Cloud e configure `GOOGLE_MAPS_API_KEY` no ambiente do
servidor (incluindo os ambientes necessários na Vercel). Restrinja a chave à
Places API e mantenha-a fora do código e do navegador. A chave não é necessária
para preencher a localização manualmente. Também é possível informar
diretamente uma URL compartilhável do Google Maps, sem API key; ela será usada
para exibir um mapa na página de detalhes do evento na área do convidado.
Os cartões de eventos dessa área abrem a página detalhada, onde o convidado
também pode consultar e atualizar sua resposta.
Ao permitir acompanhantes, o administrador pode limitar a quantidade e
escolher se o convidado pode levar cônjuge/filhos, qualquer pessoa, seguir um
aviso personalizado ou não exibir aviso. A orientação aparece no convite e na
página do evento do convidado.

## Publicação e Mercado Pago

### Privacidade e estados de publicação

Publicar é disponibilizar o convite por link, não divulgá-lo: a home mostra apenas
modelos demonstrativos do catálogo e não há listagem pública de eventos
(`GET /api/event` foi removido; `/e/*` e `/convite/*` têm `noindex` e `robots.txt`
bloqueia rastreamento, sem substituir a autorização). No painel do organizador o
estado é calculado no servidor por evento (`lib/event-publication-status.ts`):
Rascunho, Publicado, Despublicado, Cobertura expirada ou Arquivado. **Despublicar**
(com confirmação) deixa o link indisponível sem apagar respostas ou presentes; a
edição de convite publicado no Studio não consome crédito. Cada nova publicação
avulsa, inclusive após despublicar, consome o custo de créditos configurado pelo
administrador. Despublicar não devolve créditos; uma assinatura vigente pode
publicar usando suas vagas e limites, sem consumo de créditos avulsos.

Lembretes automáticos e avisos em massa só saem com a publicação efetivamente
ativa; os avisos em massa ficam registrados por destinatário no histórico
(`broadcast`). No organizador, **Ajustes > Notificações por e-mail** permite ativar
os envios do próprio evento e ajustar intervalos
(`/api/organizador/eventos/[id]/notificacoes`, sempre escopado por organização);
SMTP e flags continuam exclusivos do administrador.

Studio único: criação e edição usam o mesmo Studio de cinco etapas (Ocasião,
Detalhes, Modelo, Personalizar, Revisar). Na revisão de um convite existente ficam
o histórico de versões (aplicar uma versão no editor, sem gravar) e salvar como
modelo reutilizável (benefício do plano mensal). Em convite publicado não há
"edição privada": como os dados gerais são lidos ao vivo, **Salvar e atualizar
convite** aplica dados, design e presentes de forma atômica, mantendo link,
respostas e sem novo crédito (o servidor garante isso mesmo para chamadas diretas
da API). Para testar antes, despublique o convite. Redirect intencional:
`/organizador/eventos/[id]/personalizar` leva ao Studio (`/editar`); o editor e a
API secundários foram removidos.

Comunicação por evento no organizador (Ajustes > Notificações por e-mail): ativar
envios e intervalos, modelos de mensagem (`/modelos`), aviso em massa com seleção
dos convidados elegíveis do próprio evento (`/aviso`, no máximo um por minuto por
evento) e histórico (`/emails`, “aceito pelo provedor” não é entrega). Todas as
rotas (`/api/organizador/eventos/[id]/notificacoes|aviso|versoes`) validam sessão e
organização; SMTP e flags seguem exclusivos do admin.


Criar, editar, pré-visualizar e trocar modelos são gratuitos. A publicação é
uma ação separada e consome a cobertura do plano mensal ou um crédito avulso.
Configure a origem HTTPS com `MERCADO_PAGO_CHECKOUT_ORIGIN` (ou
`PUBLIC_APP_URL`) e as credenciais do Mercado Pago nas configurações
administrativas. Em modo de teste, configure
`MERCADO_PAGO_TEST_BUYER_EMAIL` com o e-mail real do comprador de teste usado na
recorrência; o navegador do organizador não solicita esse e-mail.

### Conciliação de pagamentos

O webhook é o caminho primário; o retorno do checkout, a consulta da tela de
pagamento e o cron `/api/cron/billing` (protegido por `CRON_SECRET`) usam o mesmo
serviço de conciliação, que confirma tudo na API do Mercado Pago. O cron
reconcilia, em lotes de 25, pedidos pendentes, em processamento, em conciliação
e inclusive expirados localmente dos últimos 30 dias: expirar na interface não
encerra a cobrança, e uma aprovação tardia é concedida uma única vez. O
`vercel.json` agenda uma execução diária; planos com frequência maior permitem
reduzir o intervalo, ou o endpoint pode ser chamado por um agendador externo com
`Authorization: Bearer <CRON_SECRET>`. Pix aparece no Checkout Pro hospedado
quando a conta Mercado Pago o habilita; a aplicação não exclui meios de
pagamento. O admin tem a página **Cobrança > Webhooks** (diagnóstico persistente,
sem corpo nem segredos, retido por 90 dias) e a consulta auditada de pedidos em
**Pagamentos**, que apenas consulta o Mercado Pago. Um segundo pagamento real
para o mesmo pedido é registrado como `duplicate_payment` no ledger, sem novo
benefício e sem estorno automático.

### E-mail e notificações automáticas

O ConvitePlus envia comunicações automáticas por e-mail de acordo com a
confirmação de presença (RSVP) de cada convidado. Toda a comunicação SMTP
acontece exclusivamente no servidor, usando a conta profissional configurada
pelo administrador.

#### Configuração SMTP (Hostinger)

Em **Configurações > E-mail**, informe:

- **E-mail remetente:** `coddexdeveloper@conviteplus.online`
- **Nome do remetente:** `ConvitePlus`
- **Servidor SMTP:** `smtp.hostinger.com`
- **Porta:** `465` (com criptografia **SSL/TLS**) ou `587` (com **STARTTLS**)
- **Usuário SMTP:** o endereço completo da conta de e-mail
- **Senha SMTP:** a senha da própria caixa de e-mail

A senha SMTP é criptografada no banco com AES-256-GCM (chave derivada de
`JWT_SECRET`) e nunca é devolvida ao navegador, a logs ou a respostas de API.

O botão **Enviar e-mail de teste** envia uma mensagem real usando os dados
preenchidos naquele momento, **sem salvar** as configurações. Em caso de erro, a
mensagem indica problemas prováveis de autenticação, conexão, porta ou
criptografia, sem expor dados sensíveis. Os envios automáticos só podem ser
**ativados** depois que a conexão SMTP for validada com sucesso; ao salvar com a
chave de ativação ligada, o servidor refaz a verificação e, se ela falhar, mantém
os envios desativados. O administrador pode atualizar as configurações e testar
novamente sempre que necessário.

Como alternativa às variáveis de ambiente, é possível configurar
`SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME` e
`SMTP_PASSWORD`; a tela do painel continua sendo a forma recomendada.

#### Modelos de mensagens

Os modelos são configurados **individualmente por evento**. Em **Gerenciar
evento → Ajustes → Modelos de notificações**, o administrador é direcionado para
`/admin/eventos/[id]/modelos`, que organiza os modelos em **abas** (no mesmo
estilo de `/admin/configuracoes`): cada aba traz o assunto, o conteúdo, a prévia e
o próprio botão **Salvar este modelo**, com gravação individual e indicador de
alterações não salvas. Também é possível recarregar o padrão do ConvitePlus em
cada aba:

1. **Lembrete de evento próximo** — convidados confirmados (`Vou`).
2. **Lembrete de confirmação** — convidados indecisos (`Talvez`).
3. **Convite ainda disponível** — convidados que não vão (`Não vou`).

As mensagens aceitam variáveis entre chaves duplas, substituídas pelos dados
reais no momento do envio:

`{{nome_convidado}}`, `{{nome_evento}}`, `{{data_evento}}`,
`{{horario_evento}}`, `{{local_evento}}`, `{{prazo_confirmacao}}`,
`{{link_convite}}`, `{{link_dashboard}}`, `{{nome_organizador}}` e
`{{contato_organizador}}`.

Modelos com variáveis desconhecidas ou com variáveis obrigatórias ausentes não
são aceitos. Os e-mails são gerados em HTML responsivo com versão em texto
simples, alinhados à identidade do ConvitePlus.

As prévias (de modelos e de avisos em massa) usam os **dados reais** do evento e
de um convidado já cadastrado — nome, data, horário, local, prazo, links e dados
do organizador — em vez de valores fictícios.

#### Configurações por evento

Na página do evento (`/admin/eventos/[id]`), em **Ajustes > Notificações por
e-mail**, cada evento possui configurações independentes:

- Ativar ou desativar os envios automáticos daquele evento (sem alterar as
  respostas de presença).
- **Intervalos de envio** — modal com os dias de antecedência dos lembretes de
  confirmados, indecisos e do lembrete final.
- **Modelos de notificações** — página `/admin/eventos/[id]/modelos` para
  personalizar os três modelos exclusivamente daquele evento ou usar o padrão.
- **Enviar aviso em massa** — página `/admin/eventos/[id]/aviso` para enviar
  uma mensagem avulsa aos convidados selecionados.

As alterações de um evento não afetam os demais. O agendador lê os intervalos e
modelos do próprio evento no momento de programar os envios.

#### Avisos em massa

Em **Ajustes → Notificações por e-mail → Enviar aviso em massa**, o
administrador é direcionado para `/admin/eventos/[id]/aviso`, onde o envio
acontece em **duas etapas na mesma rota**, com troca dinâmica de conteúdo:

1. **Destinatários** — busca por nome ou e-mail, seleção individual e
   **Selecionar todos** (limite de 200 por envio). A lista traz apenas contas com
   **e-mail verificado** e notificações ativas; quem não tem e-mail, ainda não
   verificou o endereço ou optou por não receber aparece somente como contagem,
   na nota abaixo da lista.
2. **Mensagem** — assunto, conteúdo com as mesmas variáveis dos modelos, prévia
   responsiva com os dados reais do evento e de um convidado e confirmação
   obrigatória antes do disparo.

O botão de link do e-mail é **opcional**: por padrão vem como “Acessar meu
convite” apontando para o `{{link_convite}}` individual de cada convidado, mas o
texto do botão e a URL podem ser editados (inclusive com variáveis) ou o botão
pode ser removido. O envio usa o SMTP configurado, reaproveita uma única conexão
e o resultado (enviados e falhas por endereço) aparece na própria página.

#### E-mail dos convidados e LGPD

Contas autenticadas pelo Google aproveitam o e-mail verificado da conta. Contas
criadas por telefone podem adicionar/atualizar um e-mail no dashboard do
convidado; o endereço precisa ser **verificado** por um link enviado por e-mail
antes de ser usado. O convidado pode desativar o recebimento de notificações a
qualquer momento. Convidados sem e-mail válido não recebem mensagens, e a
situação é registrada no histórico para o administrador. Os e-mails são usados
apenas para comunicações relacionadas aos eventos, sem publicidade.

#### Autenticação por e-mail (OTP) e Google OAuth

O acesso dos convidados agora usa o **e-mail como identificação principal**. O
telefone deixou de ser credencial e passou a ser apenas contato (WhatsApp).

- **E-mail + código OTP:** o convidado informa o e-mail e recebe um código de 6
  dígitos enviado pela infraestrutura SMTP já configurada. O código tem validade
  de 10 minutos, é de uso único, fica armazenado apenas como hash e possui
  limite de tentativas, intervalo entre reenvios e rate limiting.
- **Google OAuth 2.0:** permite acesso direto, sem OTP. O backend valida o
  token, exige `email_verified = true` e vincula a identidade Google (`sub`) à
  conta quando o e-mail já pertence a uma conta existente — nos dois sentidos.
- **Sessão de 8 horas:** mantida entre abas e reinicializações do navegador.
  Ao sair da conta, a sessão é encerrada no servidor.

#### Migração das contas antigas por telefone

Se você já tinha um e-mail verificado ou o Google vinculado, entre com essa
credencial para acessar seus eventos. Se a conta antiga só tinha telefone ou
algum evento deixou de aparecer, peça ajuda ao organizador. Os registros antigos
são preservados para conferência.

#### Convites por e-mail

Na rota `/convite/[id]`, o formulário solicita e-mail e nome (o telefone não é
mais pedido). Ao clicar em **Enviar código e resposta**, o convidado é levado
para `/convite/[id]/codigo`, onde digita o código de 6 dígitos. A resposta
escolhida (Vou/Talvez/Não vou e acompanhantes) fica preservada em um rascunho da
sessão do navegador, então basta confirmar o código para registrar o RSVP.

A tela de confirmação mostra um contador em tempo real com o tempo restante do
código (10 minutos), permite **reenviar o código** (até 3 reenvios a cada 2
minutos, com intervalo mínimo de 30s) e oferece um link para voltar ao convite,
que restaura a resposta já escolhida. Um aviso discreto recomenda verificar a
caixa de spam caso o e-mail não chegue.

O endpoint `POST /api/rsvp/[eventId]/code` valida o link assinado do convite,
aplica a política de reenvio e envia o OTP com a finalidade `rsvp`; o código é
validado no `POST /api/rsvp/[eventId]`. Um cartão flutuante oferece acesso pelo
Google diretamente na página do convite, preservando o ID do evento ao retornar.

Após o primeiro acesso sem telefone, um modal **Complete seu perfil** convida o
convidado a adicionar nome e telefone de contato (opcional, sem SMS/OTP).

#### E-mails de conta do convidado

Quando uma conta de convidado é criada — pelo código de acesso enviado ao
e-mail, pelo login com Google ou automaticamente na primeira confirmação de
presença — o convidado recebe um e-mail de **boas-vindas** com o resumo do que
pode fazer na área do convidado e um botão para `/convidado`.

Se o convidado excluir a conta em **Minha conta > Excluir conta**, o servidor
guarda o e-mail verificado antes de remover o documento e, depois que a
transação é concluída, envia um e-mail confirmando a exclusão. O botão **Criar
uma nova conta** leva para `/convidado/entrar`, onde é possível recomeçar com código
por e-mail ou Google. Endereços não verificados não recebem esse e-mail, para
evitar mensagens a caixas de terceiros.

Os dois envios usam o SMTP configurado em **Configurações > E-mail**; falhas de
envio não bloqueiam a criação nem a exclusão da conta (ficam registradas no log
do servidor).

Os lembretes e o e-mail de acompanhamento ("Seu convite continua de pé") montam
o botão **Acessar meu convite** com
`{PUBLIC_APP_URL}/convite/{id}?token={token}`, usando o mesmo token assinado do
link do convite. Sem o `token`, a página do convite é exibida como inválida.



A rotina de envio roda em `GET /api/cron/notifications`, protegida pelo cabeçalho
`Authorization: Bearer <CRON_SECRET>`. A Vercel chama essa rota conforme o
`vercel.json` (diariamente às 8h UTC no plano Hobby). O plano Hobby da Vercel
limita o Cron a uma execução diária; para intervalos menores, use o plano Pro ou
um agendador externo (ex.: cron-job.org) que chame o endpoint com o
`CRON_SECRET`.

A rotina consulta eventos ativos, identifica convidados elegíveis pelo status
atual, respeita o prazo de confirmação e o fuso **America/Sao_Paulo**, envia os
e-mails e registra o resultado. Há controle de idempotência por
`(evento, convidado, tipo)` para evitar duplicidades, e falhas de SMTP são
registradas com nova tentativa controlada (até 3 tentativas). Se o status do
convidado mudar antes do envio, a notificação deixa de ser pertinente e não é
enviada. Lembretes de convidados "Talvez" só são enviados quando o evento possui
prazo de confirmação configurado.

#### Histórico de envios

Em **Notificações > E-mails enviados** (`/admin/notificacoes/emails`), o
administrador acompanha nome do convidado, evento, destinatário, tipo de
notificação, data da tentativa, situação (`Pendente`, `Enviado`, `Falhou` ou
`Ignorado`) e o motivo da falha. "Enviado" significa que o servidor SMTP aceitou
a mensagem, não que ela foi entregue ou aberta na caixa de entrada.



Importe o repositório na Vercel usando o preset Next.js; não é necessário um
`vercel.json`. Configure as variáveis de ambiente em **Project Settings >
Environment Variables** antes do primeiro deploy:

- Obrigatórias: `MONGODB_URI`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` e `JWT_SECRET`
  (com pelo menos 32 bytes aleatórios).
- Agendamento de e-mails: `CRON_SECRET` (valor aleatório com pelo menos 32
  caracteres) para proteger a rota `/api/cron/notifications` chamada pelo
  Vercel Cron.
- E-mail: configure o SMTP na tela **Configurações > E-mail** do painel ou use
  as variáveis `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME`, `SMTP_HOST`, `SMTP_PORT`,
  `SMTP_USERNAME` e `SMTP_PASSWORD` como fallback.
- Google OAuth: configure as credenciais e a URL pública na tela OAuth do
  dashboard ou defina `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` e
  `PUBLIC_APP_URL` no ambiente.
- Busca de locais: `GOOGLE_MAPS_API_KEY` (opcional, Places API (New)).
- Cloudinary: configure no painel administrativo ou use
  `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` e `CLOUDINARY_API_SECRET`.

Associe as variáveis aos ambientes Production e Preview conforme necessário.
Depois de definir ou alterar variáveis, faça um novo deploy para que tenham
efeito. O MongoDB deve aceitar conexões de saída do projeto Vercel; prefira
conectividade privada ou egress estático quando disponível e use um usuário de
banco com permissões mínimas. Cadastre também a URL de callback OAuth do domínio
implantado (`https://seu-dominio/api/guest/auth/google/callback`) no Google
Cloud Console. A Vercel cria deployments Preview para branches quando a
integração Git está habilitada; o deployment de produção segue a branch
Production configurada no projeto.


## Dashboard comercial, Analytics e divulgação

O painel /admin mostra o mês calendário atual (horário de Brasília, incluindo hoje) a partir do ledger de cobranças reconhecidas em produção, com deduplicação pelo ID do pagamento. Vendas incluem renovações, e estornos são apresentados à parte. A receita após estornos não equivale a lucro nem desconta tarifas ou impostos.

### Configurar audiência da home

1. Crie uma propriedade Google Analytics 4 e um fluxo web exclusivo do ConvitePlus. Configure o fuso da propriedade como America/Sao_Paulo.
2. Na Vercel (ambiente Production), configure NEXT_PUBLIC_GA_MEASUREMENT_ID com o identificador G-... e faça novo deploy. A coleta só começa após o aceite opcional na home. Não adicione a mesma tag em outro layout.
3. Desative a medição otimizada automática no fluxo web (especialmente mudanças de histórico, cliques e formulários) para evitar coletar URLs privadas ou duplicar pageviews. A implementação envia somente page_view da home e home_create_invite_click, sem identificadores de conta nem informações de convidados. A personalização de anúncios permanece desabilitada.
4. Ative Google Analytics Data API no Google Cloud. Crie uma conta de serviço dedicada, adicione seu e-mail como leitor da propriedade GA4 e configure GA_PROPERTY_ID (ID numérico da propriedade), GA_SERVICE_ACCOUNT_EMAIL e GA_SERVICE_ACCOUNT_PRIVATE_KEY (chave privada PEM) como segredos do servidor na Vercel. Nunca use NEXT_PUBLIC_ nas credenciais de leitura nem faça commit da chave.
5. Configure a política de privacidade real do serviço e revise o consentimento conforme os tratamentos efetivamente utilizados antes da publicação. Verifique no DebugView que nenhuma rota privada está sendo coletada.
6. Os relatórios do painel utilizam dias completos, não são em tempo real e mostram apenas o tráfego medido. Se não houver credencial ou se a API falhar, o painel informa a indisponibilidade; não inventa números. Sessões e engajamento são filtrados por sessões iniciadas na home; usuários/visualizações são filtrados por pagePath = /.

### SEO e campanhas

- Configure PUBLIC_APP_URL com a origem HTTPS do domínio oficial (sem caminho). O sitemap.xml e a canonical usam essa origem; na Vercel Production existe fallback para o domínio de produção.
- Verifique a propriedade no Google Search Console, envie /sitemap.xml e solicite inspeção da home. Cadastre também no Bing Webmaster Tools, se desejado. Indexação e posicionamento dependem dos buscadores.
- A página inicial tem título, descrição, Open Graph, canonical e H1 descritivos; convites privados e áreas autenticadas não fazem parte do sitemap.
- No painel, use o gerador de links UTM e os atalhos do Google Ads e Meta Ads. As campanhas, orçamento, faturamento e publicação são gerenciados nas plataformas externas. Não há compra automática de mídia, anúncios de terceiros no site nem integração de custos/ROAS neste estágio. Para medir compras atribuídas às campanhas, implemente posteriormente a atribuição com consentimento e eventos de conversão confirmados pelo servidor, sem duplicar cobranças.
- Valide npm run typecheck, npm run lint, npm run build e testes do projeto antes de publicar. Confira dados reais de produção versus painel, relatórios GA4, consentimento/recusa, navegação privada, sitemap e metadados.

### Remarketing com consentimento

- Em /admin/marketing, informe o ID Google Ads AW-... e/ou o ID numérico do Meta Pixel. Ative os canais individualmente e salve. Não é necessário inserir tokens privados para as tags de navegador. Os canais começam desativados.
- O banner separa análise e publicidade; o aceite antigo de analytics não vale como autorização de anúncios. A escolha é armazenada localmente por 180 dias e solicitada novamente se os identificadores ativos mudarem. Nenhuma tag é carregada antes da autorização correspondente. Os eventos de publicidade se limitam à home e, opcionalmente, ao clique em criar convite. Não há eventos de compra, CAPI, correspondência avançada ou envio de dados de contas/convidados.
- Desative a coleta automática de eventos e correspondência avançada no Meta Events Manager e a medição otimizada/alterações automáticas de histórico e eventos no Google; mantenha destinos e propriedades separados quando necessário para respeitar as categorias. Configure a política de privacidade completa e valide a integração antes de ativar em produção.
- Crie públicos de visitantes (ex. 30 dias) nas plataformas e campanhas de remarketing com orçamento e criativos próprios. Ativar um ID não comprova conexão, não cria anúncios nem garante entrega. Use Google Tag Assistant e Meta Pixel Helper/Test Events para verificar eventos, inclusive recusa, aceite exclusivo de análise, aceite de publicidade, revogação e navegação para rotas privadas. Teste em Safari/iOS, bloqueadores e diferentes origens. A revogação interrompe coleta futura no site; não apaga retroativamente dados já recebidos pelos provedores.
- Configurações são atualizadas em novas cargas da home; abas já abertas podem manter a configuração até serem recarregadas. Nenhuma tag deve ser incluída em layouts globais ou páginas privadas.

### Configurações independentes de publicidade

- A área /admin/marketing lista as integrações; /admin/marketing/google-ads e /admin/marketing/meta-pixel possuem formulários, salvamento, evento de clique e ativação próprios. O salvamento altera somente campos do provedor solicitado. Alterar um identificador invalida sua verificação e desativa somente aquele provedor.
- Após salvar, o painel exibe o cartão Configurado, inicialmente aguardando validação. Prepare um teste de 30 minutos, abra a página de teste autenticada e autorize o envio. Confira o evento no diagnóstico oficial (Google Tag Assistant ou Meta Events Manager); somente então confirme manualmente no painel. O carregamento do script não comprova recebimento. A confirmação é auditada, mas não há verificação automática pela API de anúncios. Os eventos de teste podem aparecer no provedor; exclua /marketing-teste/ das audiências de produção.
- Após confirmação, o botão Ativar/Desativar controla a tag correspondente sem remover o ID. O endpoint público não fornece IDs não validados ou desativados. Configurações antigas sem confirmação ficam desativadas até validação. Os logos de marca são referenciados das cópias em Wikimedia Commons; não são indicação de parceria.


## Automações de e-mail

Acesse **Admin → Comunicação → Automações** para consultar o catálogo, prévias, histórico, métricas e testes. Os testes administrativos usam somente o contato SMTP configurado. O motor utiliza o logo global e respeita a configuração geral de envio por e-mail. Avisos comerciais começam desativados, podem ser ativados individualmente e oferecem descadastro com confirmação, intervalo mínimo de 24 horas e limite semanal. Compras de teste não geram disparos para clientes. Comprovantes de pagamentos aprovados permanecem no fluxo existente, evitando duplicidade. Não existe alerta de expiração de créditos avulsos.

Os gatilhos registram avisos após a confirmação da operação de origem; falhas de notificação não devem interromper autenticação, publicação ou conciliação. Registros na fila têm chaves idempotentes, lease, tentativas e estado incerto (sem reenvio automático quando não se sabe se o SMTP aceitou). Uma indisponibilidade de banco imediatamente após o commit pode impedir o registro inicial de um aviso; a fila não é atomicamente persistida na mesma transação de negócio. Os lembretes consultam o estado atual antes do envio. Os crons existentes em vercel.json permanecem diários; os atrasos são mínimos, e lembretes podem esperar até o próximo ciclo. Não são necessários novos segredos além do SMTP, PUBLIC_APP_URL, JWT_SECRET e CRON_SECRET já utilizados pela aplicação.

Validação local: `npm run typecheck`, `node --test tests/notifications.test.mjs`, `npm run build`. Verifique SMTP e envio de teste antes de ativar campanhas. A aceitação pelo SMTP não comprova entrega ou leitura.

<!-- Deploy retry: 2026-12-09 -->
