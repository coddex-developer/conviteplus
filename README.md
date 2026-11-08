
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

## Painel administrativo

Configure no `.env.local` as variáveis `MONGODB_URI`, `ADMIN_USERNAME`,
`ADMIN_PASSWORD` e `JWT_SECRET`. O segredo JWT deve ter pelo menos 32 bytes;
gere um valor aleatório e mantenha-o fora do controle de versão. Acesse
`/login` para entrar. Se já estiver autenticado, essa rota redireciona para
`/dashboard`; o dashboard também exige sessão válida no servidor. A autenticação
usa `/api/auth`, e a listagem protegida do painel usa `/api/dashboard/events`.
A sessão administrativa usa um cookie HttpOnly com validade de oito horas. O
usuário e a senha do painel são definidos pelo responsável pela implantação,
não por um cadastro público.

No painel é possível criar, editar e excluir eventos, copiar o link de convite e
consultar as respostas. O convite fica disponível em `/convite/[id]`. Ao
responder por um link de convite, o convidado recebe uma sessão JWT HttpOnly por
8 horas e é direcionado ao `/guest/dashboard`. A rota antiga `/presenca`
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

Quando o convidado recebe diretamente um convite, pode responder sem Google e
usar a sessão de oito horas. Se o OAuth Google estiver ativo, o dashboard
mostra a opção de vincular a conta Google existente sem remover ou recriar seus
eventos, respostas e pedidos. Novas contas Google precisam informar um telefone
que ainda não esteja associado a dados existentes; uma conta já existente deve
ser vinculada a partir da sessão autenticada para preservar seus dados.
Nenhum serviço de SMS ou e-mail transacional é utilizado. As solicitações do
catálogo são notificadas dentro do dashboard administrativo.

O link de convite compartilhado pelo dashboard contém uma assinatura que
autoriza a resposta direta sem aprovação do catálogo. Links antigos sem essa
assinatura precisam ser compartilhados novamente. O link permite a resposta
inicial usando o telefone informado e emite uma sessão de 8 horas; portanto,
quem tiver acesso ao link pode iniciar essa sessão para o telefone submetido.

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

### Deploy na Vercel

Importe o repositório na Vercel usando o preset Next.js; não é necessário um
`vercel.json`. Configure as variáveis de ambiente em **Project Settings >
Environment Variables** antes do primeiro deploy:

- Obrigatórias: `MONGODB_URI`, `ADMIN_USERNAME`, `ADMIN_PASSWORD` e `JWT_SECRET`
  (com pelo menos 32 bytes aleatórios).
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