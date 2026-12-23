import {
  Bell, BookOpen, Building2, CalendarDays, ClipboardList, CreditCard, Crown,
  Database, House, LifeBuoy, Mail, Megaphone, Package, Plug, Settings2,
  ShieldCheck, Star, Ticket, UserRound, Wallet, Webhook, Zap, ReceiptText,
  ChartNoAxesCombined, FileText, MailOpen, MessageCircle, Settings, ShoppingBag, Target, UsersRound, type LucideIcon,
} from "lucide-react";

export type AppRole = "admin" | "organizer" | "guest";
export type ShellLink = { href: string; label: string; icon: LucideIcon };
export type ShellGroup = { label: string; items: ShellLink[]; icon?: LucideIcon };
export type ShellNavigation = {
  home: string;
  title: string;
  groups: ShellGroup[];
  quickLinks: ShellLink[];
  accountLinks: ShellLink[];
  logoutEndpoint: string;
  loginHref: string;
};

const link = (href: string, label: string, icon: LucideIcon): ShellLink => ({ href, label, icon });

/** Presentation only. Every destination keeps its existing server authorization. */
export function shellNavigation(role: AppRole, flags: { ticketingEnabled?: boolean; canReceive?: boolean } = {}): ShellNavigation {
  if (role === "guest") {
    const items = [
      link("/convidado", "Início", House),
      link("/convidado/convites", "Convites", CalendarDays),
      ...(flags.ticketingEnabled ? [link("/convidado/ingressos", "Ingressos", Ticket)] : []),
      link("/convidado/notificacoes", "Notificações", Bell),
      link("/convidado/conta", "Conta", UserRound),
    ];
    return {
      home: "/convidado", title: "Área do convidado", groups: [{ label: "Seu painel", items }],
      quickLinks: items.filter(item => ["/convidado", "/convidado/convites", "/convidado/ingressos", "/convidado/conta"].includes(item.href)),
      accountLinks: [link("/convidado/conta", "Minha conta", UserRound), link("/convidado/conta/seguranca", "Privacidade e segurança", ShieldCheck), link("/convidado/ajuda", "Ajuda e atendimento", LifeBuoy)],
      logoutEndpoint: "/api/guest/auth/session", loginHref: "/convidado/entrar",
    };
  }
  if (role === "organizer") {
    const items = [
      link("/organizador", "Início", House),
      link("/organizador/eventos", "Eventos", CalendarDays),
      link("/organizador/ajuda", "Ajuda", LifeBuoy),
      link("/organizador/conta", "Conta", UserRound),
    ];
    const subscription = [
      link("/organizador/assinatura", "Assinatura", CreditCard),
      link("/organizador/assinatura/ofertas", "Contratar planos ou créditos", Crown),
      link("/organizador/assinatura/pagamentos", "Minhas compras", ReceiptText),
    ];
    const groups: ShellGroup[] = [
      { label: "Seu painel", items },
      { label: "Planos e créditos", items: subscription },
      ...(flags.ticketingEnabled && flags.canReceive ? [{ label: "Vendas de ingressos", items: [link("/organizador/ingressos/recebimentos", "Recebimentos de ingressos", Wallet)] }] : []),
    ];
    const all = groups.flatMap(group => group.items);
    const quickLinks = ["/organizador", "/organizador/eventos", "/organizador/assinatura", "/organizador/conta"].map(href => all.find(item => item.href === href)!);
    return {
      home: "/organizador", title: "Área do organizador", groups,
      quickLinks,
      accountLinks: [link("/organizador/conta", "Ajustes da conta", UserRound), link("/organizador/conta/seguranca", "Privacidade e segurança", ShieldCheck), link("/organizador/notificacoes", "Notificações", Bell), ...subscription.slice(1), link("/organizador/ajuda", "Ajuda e suporte", LifeBuoy)],
      logoutEndpoint: "/api/organizador/auth", loginHref: "/entrar",
    };
  }
  const groups: ShellGroup[] = [
    { label: "Visão do negócio", items: [link("/admin", "Visão geral", House), link("/admin/pendencias", "Pendências", ClipboardList)] },
    { label: "Gestão comercial", icon: ShoppingBag, items: [link("/admin/planos", "Planos e créditos", Package), link("/admin/assinaturas", "Assinaturas", Star), link("/admin/pagamentos", "Pagamentos", CreditCard), link("/admin/ingressos", "Ingressos", Ticket)] },
    { label: "Marketing", icon: Target, items: [link("/admin/marketing", "Publicidade e remarketing", Megaphone), link("/admin/marketing/audiencia", "Audiência", ChartNoAxesCombined)] },
    { label: "Usuários e conteúdo", icon: UsersRound, items: [link("/admin/organizadores", "Organizadores", Building2), link("/admin/convidados", "Convidados", UserRound), link("/admin/eventos", "Eventos", CalendarDays)] },
    { label: "Comunicação", icon: MessageCircle, items: [link("/admin/notificacoes", "Notificações", Bell), link("/admin/automacoes", "Automações", Zap), link("/admin/notificacoes/emails", "Histórico de e-mails", MailOpen), link("/admin/configuracoes/email", "E-mail e SMTP", Mail), link("/admin/suporte", "Suporte", LifeBuoy), link("/admin/documentacao", "Central de ajuda", BookOpen)] },
    { label: "Plataforma", icon: Settings, items: [link("/admin/configuracoes/integracoes", "Integrações", Plug), link("/admin/configuracoes", "Configurações", Settings2), link("/admin/prontidao", "Prontidão de segurança", ShieldCheck), link("/admin/saude", "Saúde do banco", Database), link("/admin/webhooks", "Webhooks", Webhook), link("/admin/logs", "Auditoria", FileText)] },
  ];
  const shortcuts = ["/admin", "/admin/eventos", "/admin/organizadores", "/admin/planos", "/admin/configuracoes"];
  const all = groups.flatMap(group => group.items);
  return {
    home: "/admin", title: "Painel administrativo", groups,
    quickLinks: shortcuts.map(href => all.find(item => item.href === href)!),
    accountLinks: [link("/admin/configuracoes/perfil", "Meu perfil", UserRound), link("/admin/prontidao", "Prontidão de segurança", ShieldCheck), link("/admin/documentacao", "Central de ajuda", BookOpen)],
    logoutEndpoint: "/api/auth", loginHref: "/admin/entrar",
  };
}

export function shellDestinations(navigation: ShellNavigation) {
  const seen = new Set<string>();
  return [...navigation.groups.flatMap(group => group.items.map(item => ({ ...item, group: group.label }))), ...navigation.accountLinks.map(item => ({ ...item, group: "Sua conta" }))]
    .filter(item => { if (seen.has(item.href)) return false; seen.add(item.href); return true; });
}

export function activeShellHref(pathname: string, navigation: ShellNavigation) {
  return navigation.groups.flatMap(group => group.items).sort((a, b) => b.href.length - a.href.length)
    .find(item => pathname === item.href || (item.href !== navigation.home && pathname.startsWith(item.href + "/")))?.href;
}
