import { extraHelpArticles } from "@/lib/help-seed-content";

export const helpCategories = {
  organizadores: "Para organizadores",
  estudio: "Estúdio e personalização",
  publicacao: "Publicação e compartilhamento",
  convidados: "Para convidados",
  financeiro: "Planos, créditos e pagamentos",
  conta: "Conta e segurança",
  aplicativo: "Aplicativo e notificações",
  problemas: "Solução de problemas",
  perguntas: "Perguntas frequentes",
} as const;

export type HelpCategory = keyof typeof helpCategories;
export type HelpArticle = { slug: string; title: string; summary: string; category: HelpCategory; body: string; state: "draft" | "published" | "archived"; keywords?: string; featured?: boolean; sortOrder?: number; updatedAt?: string };

const baseHelpArticles: HelpArticle[] = [
  {
    featured: true,
    slug: "criar-meu-evento",
    title: "Como criar meu primeiro evento",
    summary: "Cadastre o evento, revise o convite e compartilhe com seus convidados.",
    category: "organizadores",
    state: "published",
    body: "1. Abra **Meus eventos** e escolha **Novo evento**.\n2. Preencha o nome, a data, o horário e o endereço.\n3. Na tela do evento, adicione pessoas em **Convidados** e revise o resultado em **Prévia do convite**.\n4. Publique o evento quando estiver pronto. Use **Convite individual** na lista de convidados, quando disponível, para emitir um link com validade e destinatário definidos.",
  },
  {
    featured: true,
    slug: "publicacao-e-creditos",
    title: "Como funcionam a publicação e os créditos",
    summary: "Saiba quando seus créditos são utilizados e como funciona a validade do convite.",
    category: "organizadores",
    state: "published",
    body: "Crie e salve seu convite no Estúdio. Na página de gerenciamento, escolha Publicar quando estiver pronto. Salvar ou editar não desconta créditos.\n\nOs créditos comprados não vencem. Cada nova publicação avulsa vale 30 dias, contados da confirmação. Ao despublicar, o link fica indisponível e o consumo anterior não é devolvido. Publicar novamente com créditos inicia um novo prazo de 30 dias pelo custo vigente.\n\nEditar um convite ativo mantém o mesmo link e a validade original. Após o vencimento, suas informações, convidados, respostas e presentes continuam no painel; uma republicação reativa o mesmo link. A data do evento e o prazo de confirmação são independentes da validade da publicação.\n\nAssinaturas seguem os limites e a vigência do plano. Convites antigos contratados sem prazo de publicação mantêm a condição anterior até serem publicados novamente.",
  },
  {
    featured: true,
    slug: "responder-convite",
    title: "Como confirmar minha presença",
    summary: "Abra seu convite, verifique o e-mail e envie sua resposta.",
    category: "convidados",
    state: "published",
    body: "Abra o link enviado pelo organizador. Escolha se vai, se ainda está em dúvida ou se não vai. Se o organizador definiu um e-mail no convite individual, use esse endereço. Caso contrário, utilize seu próprio e-mail verificado. Se o convite permitir acompanhantes, informe também quem vai com você.\n\nConsulte sua resposta na sua área de convidado. Se o evento aceitar alterações e o prazo estiver aberto, você pode atualizar a resposta.\n\nNão usa internet ou não tem e-mail? Informe sua resposta diretamente ao organizador. Ele pode registrar sua presença sem criar uma conta para você. Consulte [a participação assistida](/ajuda/participacao-assistida-convidados).",
  },
  {
    slug: "convite-invalido",
    title: "Meu link está inválido. O que faço?",
    summary: "Saiba o que conferir quando um convite não abre ou o e-mail não é aceito.",
    category: "perguntas",
    state: "published",
    body: "Abra o link completo enviado pelo organizador. Se o link venceu, peça uma nova emissão. Se o e-mail não for aceito, confirme com o organizador qual foi usado na emissão.\n\nSe o convite tiver um e-mail definido e sua conta for diferente, saia e verifique o endereço indicado antes de responder. Se houver uma vinculação incorreta, procure o suporte. Revogar o link não desfaz uma conta já vinculada. Consulte [os cuidados com convites individuais](/ajuda/vincular-convidado-manual).",
  },
];

export const initialHelpArticles: HelpArticle[] = [...baseHelpArticles,...extraHelpArticles];
