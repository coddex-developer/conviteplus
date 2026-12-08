"use client";

import { ThemePicker } from "@/components/ui/app-theme";

import { ControlButton } from "@/components/ui/controls";
import { BrandLogo } from "@/components/brand-logo";
import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell, BookOpen, Building2, CalendarDays, ClipboardList, CreditCard, Database,
  LayoutDashboard, LifeBuoy, LogOut, Mail, Menu, Megaphone, Package, Plug, Settings2,
  Star, UserRound, Webhook, X, Zap, type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { toast } from "sonner";
import { AdminNotificationBell } from "@/components/dashboard/admin-notification-bell";

type NavItem = { href: string; label: string; icon: LucideIcon };

const overview = { href: "/admin", label: "Visão geral", icon: LayoutDashboard };
const plans = { href: "/admin/planos", label: "Planos e créditos", icon: Package };
const organizations = { href: "/admin/organizadores", label: "Organizadores", icon: Building2 };
const events = { href: "/admin/eventos", label: "Eventos", icon: CalendarDays };
const settings = { href: "/admin/configuracoes", label: "Configurações", icon: Settings2 };

const groups: { label: string; items: NavItem[] }[] = [
  { label: "Visão do negócio", items: [overview] },
  { label: "Gestão comercial", items: [
    plans,
    { href: "/admin/assinaturas", label: "Assinaturas", icon: Star },
    { href: "/admin/pagamentos", label: "Pagamentos", icon: CreditCard },
    { href: "/admin/ingressos", label: "Ingressos", icon: ClipboardList },
  ] },
  { label: "Marketing", items: [{ href: "/admin/marketing", label: "Publicidade e remarketing", icon: Megaphone }] },
  { label: "Usuários e conteúdo", items: [
    organizations,
    { href: "/admin/convidados", label: "Convidados", icon: UserRound },
    events,
  ] },
  { label: "Comunicação", items: [
    { href: "/admin/notificacoes", label: "Notificações", icon: Bell },
    { href: "/admin/automacoes", label: "Automações", icon: Zap },
    { href: "/admin/notificacoes/emails", label: "Histórico de e-mails", icon: Mail },
    { href: "/admin/configuracoes/email", label: "E-mail e SMTP", icon: Mail },
    { href: "/admin/suporte", label: "Suporte", icon: LifeBuoy },
    { href: "/admin/documentacao", label: "Central de ajuda", icon: BookOpen },
  ] },
  { label: "Plataforma", items: [
    { href: "/admin/configuracoes/integracoes", label: "Integrações", icon: Plug },
    settings,
    { href: "/admin/saude", label: "Saúde do banco", icon: Database },
    { href: "/admin/webhooks", label: "Webhooks", icon: Webhook },
    { href: "/admin/logs", label: "Auditoria", icon: ClipboardList },
  ] },
];

const quickLinks = [
  { ...overview, label: "Início" },
  events,
  { ...organizations, label: "Contas" },
  { ...plans, label: "Cobrança" },
  { ...settings, label: "Ajustes" },
];

const quickPaths = new Set(quickLinks.map(({ href }) => href));
const menuGroups = groups.map((group) => ({
  ...group,
  items: group.items.filter(({ href }) => !quickPaths.has(href)),
})).filter(({ items }) => items.length > 0);

const routes = groups.flatMap(({ items }) => items).sort((a, b) => b.href.length - a.href.length);
const signOutClass = "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-app-ink-muted hover:bg-app-danger-soft hover:text-app-danger-ink disabled:opacity-60";

function AdminNavGroups({ activeHref, mobile = false, onNavigate }: {
  activeHref?: string;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  return (mobile ? menuGroups : groups).map(({ label, items }) => (
    <div key={label} className="space-y-1">
      <p className={cn("px-3 pb-1 text-xs font-semibold", mobile ? "text-app-ink-muted" : "text-violet-200")}>{label}</p>
      {items.map(({ href, label, icon: Icon }) => {
        const active = activeHref === href;
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors",
              mobile
                ? active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"
                : active ? "bg-violet-600 text-white" : "text-violet-50 hover:bg-white/10",
            )}
          >
            <Icon aria-hidden="true" className="size-[17px] shrink-0" />
            {label}
          </Link>
        );
      })}
    </div>
  ));
}

function AdminLogo({ desktop = false, onNavigate }: { desktop?: boolean; onNavigate?: () => void }) {
  return (
    <Link
      aria-label="ConvitePlus, início do painel administrativo"
      className={cn("flex min-w-0 items-center gap-2.5", !desktop && "lg:hidden")}
      href="/admin"
      onClick={onNavigate}
    >
      <BrandLogo alt="" width={40} height={40} className="size-9 rounded-lg" icon />
      <span className="font-heading text-sm font-semibold">ConvitePlus Admin</span>
    </Link>
  );
}

export function AdminDashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const menuOpen = menuPath === pathname;
  const closeMenu = () => setMenuPath(null);
  const activeRoute = routes.find(({ href }) =>
    pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`)),
  );
  const quickActive = activeRoute?.href;

  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth", { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      router.replace("/admin/entrar");
    } catch (error) {
      toast.error("Erro ao sair", { description: error instanceof Error ? error.message : "Tente novamente." });
      setLoggingOut(false);
    }
  }

  return (
    <div className="app-scope min-h-screen bg-app-canvas text-app-ink lg:flex">
      <aside className="sticky top-3 ml-3 hidden h-[calc(100dvh-1.5rem)] w-60 shrink-0 flex-col overflow-hidden rounded-[1.5rem] border border-violet-950 bg-[#211230] text-violet-50 lg:flex print:hidden">
        <div className="flex h-16 shrink-0 items-center border-b border-white/15 px-4">
          <AdminLogo desktop />
        </div>
        <nav aria-label="Navegação administrativa" className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
          <AdminNavGroups activeHref={activeRoute?.href} />
        </nav>
        <div className="shrink-0 space-y-3 border-t border-white/15 p-3">
          <ThemePicker/>
          <ControlButton type="button" className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-violet-50 hover:bg-white/10 disabled:opacity-60" disabled={loggingOut} onClick={logout}>
            <LogOut aria-hidden="true" className="size-[17px]" />
            {loggingOut ? "Saindo…" : "Sair da conta"}
          </ControlButton>
        </div>
      </aside>

      <div data-dashboard-column className="flex min-w-0 flex-1 flex-col">
        <header
          className="sticky top-0 z-50 border-b border-app-line bg-app-canvas/95 backdrop-blur-xl print:hidden"
          onKeyDown={(event) => {
            if (event.key === "Escape" && menuOpen) {
              closeMenu();
              menuButton.current?.focus();
            }
          }}
        >
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <AdminLogo onNavigate={closeMenu} />
            <p className="hidden truncate font-heading text-sm font-semibold lg:block">{activeRoute?.label ?? "Painel administrativo"}</p>
            <div className="flex shrink-0 items-center gap-2">
              <AdminNotificationBell />
              <ControlButton
                ref={menuButton}
                aria-controls="admin-mobile-menu"
                aria-expanded={menuOpen}
                aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
                className="inline-flex size-10 items-center justify-center rounded-xl border border-app-line bg-app-surface text-app-ink focus-visible:ring-2 focus-visible:ring-app-ring lg:hidden"
                onClick={() => setMenuPath(menuOpen ? null : pathname)}
                type="button"
              >
                {menuOpen ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
              </ControlButton>
            </div>
          </div>

          <div id="admin-mobile-menu" hidden={!menuOpen} className="absolute inset-x-0 top-full max-h-[calc(100dvh-9.5rem-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain border-y border-app-line bg-app-surface px-4 py-3 shadow-app-lg lg:hidden">
            <ThemePicker/>
            <nav aria-label="Mais opções administrativas" className="space-y-3">
              <AdminNavGroups activeHref={activeRoute?.href} mobile onNavigate={closeMenu} />
            </nav>
            <ControlButton type="button" className={cn(signOutClass, "mt-3 w-full")} disabled={loggingOut} onClick={logout}>
              <LogOut aria-hidden="true" className="size-[17px]" />
              {loggingOut ? "Saindo…" : "Sair da conta"}
            </ControlButton>
          </div>
        </header>

        <div data-dashboard-content className="min-w-0 flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
      </div>

      <nav data-dashboard-quick-nav aria-label="Navegação rápida administrativa"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-5 rounded-[1.5rem] border border-app-line bg-app-surface/95 p-1.5 shadow-app-lg backdrop-blur-xl lg:hidden print:hidden">
        {quickLinks.map(({ href, label, icon: Icon }) => {
          const active = quickActive === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} aria-label={href === settings.href ? settings.label : undefined} onClick={closeMenu}
              className={cn("flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-[1.1rem] px-1 text-[10px] font-semibold",
                active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted")}>
              <Icon size={17} aria-hidden="true" /><span className="max-w-full truncate">{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
