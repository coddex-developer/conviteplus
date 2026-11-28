
export const helpCategories = {
  organizadores: "Para organizadores",
  convidados: "Para convidados",
  perguntas: "Perguntas frequentes",
} as const;

export type HelpCategory = keyof typeof helpCategories;
export type HelpArticle = { slug: string; title: string; summary: string; category: HelpCategory; body: string; state: "draft" | "published" | "archived" };

export const initialHelpArticles: HelpArticle[] = [
  {
    slug: "criar-meu-evento",
    title: "Como criar meu primeiro evento",
    summary: "Cadastre o evento, revise o convite e compartilhe com seus convidados.",
    category: "organizadores",
    state: "published",
    body: "1. Abra **Meus eventos** e escolha **Novo evento**.\n2. Preencha o nome, a data, o horário e o endereço.\n3. Na tela do evento, adicione pessoas em **Convidados** e revise o resultado em **Prévia do convite**.\n4. Publique o evento quando estiver pronto. Use **Convite individual** na lista de convidados, quando disponível, para emitir um link com validade e destinatário definidos.",
  },
  {
    slug: "responder-convite",
    title: "Como confirmar minha presença",
    summary: "Abra seu convite, verifique o e-mail e envie sua resposta.",
    category: "convidados",
    state: "published",
    body: "Abra o link enviado pelo organizador. Escolha se vai, se ainda está em dúvida ou se não vai. Use o e-mail indicado pelo organizador para verificar sua identidade. Se o convite permitir acompanhantes, informe também quem vai com você.\n\nConsulte sua resposta na sua área de convidado. Se o evento aceitar alterações e o prazo estiver aberto, você pode atualizar a resposta.",
  },
  {
    slug: "convite-invalido",
    title: "Meu link está inválido. O que faço?",
    summary: "Saiba o que conferir quando um convite não abre ou o e-mail não é aceito.",
    category: "perguntas",
    state: "published",
    body: "Abra o link completo enviado pelo organizador. Se o link venceu, peça uma nova emissão. Se o e-mail não for aceito, confirme com o organizador qual foi usado na emissão.\n\nSe você já tem uma conta com um e-mail diferente, saia e verifique o e-mail indicado no convite antes de responder.",
  },
];
