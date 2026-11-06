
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
consultar as respostas. O convite fica disponível em `/convite/[id]`; convidados
podem consultar e alterar suas respostas em `/presenca` usando o telefone
informado no convite. O prazo de confirmação e a permissão para acompanhantes
são configuráveis em cada evento.

**Atenção:** o acesso do convidado é somente por telefone, sem código de
verificação. Portanto, qualquer pessoa que conheça esse número pode consultar e
alterar as respostas vinculadas a ele. Para uso público, prefira adicionar
verificação por SMS ou WhatsApp.