"use client";

import { AdminNotificationBell } from "@/components/dashboard/admin-notification-bell";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  BookOpen,
  CalendarDays,
  CreditCard,
  LifeBuoy,
  ClipboardList,
  UsersRound,
  Building2,
  UserRound,
  ChevronDown,
  Database,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
  Zap,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import Image from "next/image";

export function AdminDashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountsOpen, setAccountsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const onDashboard = pathname === "/admin";
  const onSettings = pathname.startsWith("/admin/configuracoes");
  const routeTitle =
    pathname === "/admin" ? "Visão geral" :
    pathname.startsWith("/admin/eventos") ? "Eventos" :
    pathname.startsWith("/admin/organizadores") ? "Organizadores" :
    pathname.startsWith("/admin/convidados") ? "Convidados" :
    pathname.startsWith("/admin/saude") ? "Saúde do banco" :
    pathname.startsWith("/admin/planos") || pathname.startsWith("/admin/assinaturas") || pathname.startsWith("/admin/pagamentos") ? "Cobrança" :
    pathname.startsWith("/admin/documentacao") ? "Central de Ajuda" :
    pathname.startsWith("/admin/suporte") ? "Suporte" :
    pathname.startsWith("/admin/automacoes") ? "Automações" :
    pathname.startsWith("/admin/logs") ? "Auditoria" :
    onSettings ? "Configurações" : "Painel";

  const navItems = [
    {
      href: "/admin",
      label: "Visão geral",
      icon: LayoutDashboard,
      active: onDashboard,
    },
    {
      href: "/admin/eventos",
      label: "Eventos",
      icon: CalendarDays,
      active: pathname.startsWith("/admin/eventos"),
    },
    {
      href: "/admin/saude",
      label: "Saúde do banco",
      icon: Database,
      active: pathname.startsWith("/admin/saude"),
    },
    {
      href: "/admin/planos",
      label: "Cobrança",
      icon: CreditCard,
      active: ["/admin/planos", "/admin/assinaturas", "/admin/pagamentos"].includes(pathname),
    },
    {
      href: "/admin/documentacao",
      label: "Central de Ajuda",
      icon: BookOpen,
      active: pathname.startsWith("/admin/documentacao"),
    },
    {
      href: "/admin/suporte",
      label: "Suporte",
      icon: LifeBuoy,
      active: pathname.startsWith("/admin/suporte"),
    },
    {
      href: "/admin/automacoes",
      label: "Automações",
      icon: Zap,
      active: pathname.startsWith("/admin/automacoes"),
    },
    {
      href: "/admin/logs",
      label: "Auditoria",
      icon: ClipboardList,
      active: pathname.startsWith("/admin/logs"),
    },
    {
      href: "/admin/configuracoes",
      label: "Configurações",
      icon: Settings2,
      active: onSettings,
    },
  ];
  const mobileNavItems = [
    navItems[0],
    navItems[1],
    { href: "/admin/organizadores", label: "Contas", icon: UsersRound, active: pathname.startsWith("/admin/organizadores") || pathname.startsWith("/admin/convidados") },
    navItems[3],
    navItems[8],
  ];
  const accountsActive = pathname.startsWith("/admin/organizadores") || pathname.startsWith("/admin/convidados");

  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth", { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      router.replace("/admin/entrar");
    } catch (error) {
      toast.error("Erro ao sair", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
      setLoggingOut(false);
    }
  }

  const desktopNavClass = (active: boolean) =>
    cn(
      "group flex min-h-11 items-center gap-3 rounded-full px-3.5 text-sm font-medium transition-[background-color,color,transform] duration-150",
      active
        ? "bg-app-brand text-app-brand-fg shadow-app-xs"
        : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"
    );

  return (
    <div className="app-scope min-h-screen bg-app-canvas text-app-ink lg:flex">
      <aside className="sticky top-3 ml-3 hidden h-[calc(100vh-1.5rem)] w-64 shrink-0 flex-col rounded-[1.75rem] border border-app-line bg-app-surface-muted/75 lg:flex print:hidden">
        <div className="flex h-16 shrink-0 items-center border-b border-app-line px-5">
          <Link
            aria-label="ConvitePlus, início do painel administrativo"
            className="flex w-full min-w-0 items-center justify-between gap-2.5"
            href="/admin"
          >
            <Image alt="logo-icon" width={720} height={720} className="w-20 rounded bg-transparent" src={'/images/logo.png'}/>
            <span className="min-w-0">
              <span className="block bg-muted shadow p-0.5 rounded-full text-xs font-semibold tracking-[0.16em] text-link-muted uppercase">
                Admin
              </span>
            </span>
          </Link>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-5">
          <nav aria-label="Navegação administrativa" className="grid gap-1">
            {navItems.slice(0, 2).map(({ href, label, icon: Icon, active }) => (
              <Link
                aria-current={active ? "page" : undefined}
                className={desktopNavClass(active)}
                href={href}
                key={href}
              >
                <Icon aria-hidden="true" className="size-[18px]" />
                <span>{label}</span>
              </Link>
            ))}
            <div className="grid gap-1">
              <button
                aria-controls="admin-accounts-menu"
                aria-expanded={accountsOpen || accountsActive}
                className={desktopNavClass(accountsActive)}
                onClick={() => setAccountsOpen((open) => !open)}
                type="button"
              >
                <UsersRound aria-hidden="true" className="size-[18px]" />
                <span>Contas</span>
                <ChevronDown aria-hidden="true" className={`ml-auto size-4 transition-transform ${accountsOpen || accountsActive ? "rotate-180" : ""}`} />
              </button>
              {(accountsOpen || accountsActive) && <div id="admin-accounts-menu" className="grid gap-1 pl-5">
                <Link href="/admin/organizadores" aria-current={pathname.startsWith("/admin/organizadores") ? "page" : undefined} className={cn("flex min-h-10 items-center gap-3 rounded-full px-3 text-sm font-medium transition", pathname.startsWith("/admin/organizadores") ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink")}>
                  <Building2 className="size-4" />Organizadores
                </Link>
                <Link href="/admin/convidados" aria-current={pathname.startsWith("/admin/convidados") ? "page" : undefined} className={cn("flex min-h-10 items-center gap-3 rounded-full px-3 text-sm font-medium transition", pathname.startsWith("/admin/convidados") ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink")}>
                  <UserRound className="size-4" />Convidados
                </Link>
              </div>}
            </div>
            {navItems.slice(2).map(({ href, label, icon: Icon, active }) => (
              <Link
                aria-current={active ? "page" : undefined}
                className={desktopNavClass(active)}
                href={href}
                key={href}
              >
                <Icon aria-hidden="true" className="size-[18px]" />
                <span>{label}</span>
              </Link>
            ))}
          </nav>

          <div className="mt-auto grid gap-1 border-t border-app-line pt-4">
            <button
              className="flex min-h-10 items-center gap-2.5 rounded-app-md px-3 text-left text-sm font-medium text-app-ink-muted transition-colors hover:bg-app-danger-soft hover:text-app-danger-ink disabled:opacity-60"
              disabled={loggingOut}
              onClick={logout}
              type="button"
            >
              <LogOut aria-hidden="true" className="size-[18px]" />
              <span>{loggingOut ? "Saindo..." : "Sair da conta"}</span>
            </button>
          </div>
        </div>
      </aside>

      <div data-dashboard-column className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-app-line bg-app-canvas/85 backdrop-blur-xl print:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                aria-label="ConvitePlus, início do painel administrativo"
                className="flex items-center gap-2.5 lg:hidden"
                href="/admin"
                onClick={() => setMenuOpen(false)}
              >
                <Image alt="logo-icon" width={720} height={720} className="w-20 rounded bg-transparent" src={'/images/logo.png'}/>
              </Link>
              <div className="hidden min-w-0 lg:block">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-app-ink-muted uppercase">
                  Painel administrativo
                </p>
                <p className="truncate font-heading text-sm font-semibold">
                  {routeTitle}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <AdminNotificationBell />
              <button
                aria-controls="admin-mobile-menu"
                aria-expanded={menuOpen}
                aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
                className="inline-flex size-10 items-center justify-center rounded-app-md border border-app-line bg-app-surface text-app-ink-muted transition hover:text-app-ink focus-visible:ring-2 focus-visible:ring-app-ring/45 lg:hidden"
                onClick={() => setMenuOpen((open) => !open)}
                type="button"
              >
                {menuOpen ? (
                  <X aria-hidden="true" className="size-5" />
                ) : (
                  <Menu aria-hidden="true" className="size-5" />
                )}
              </button>
            </div>
          </div>

          {menuOpen && (
            <nav
              aria-label="Menu administrativo"
              className="border-t border-app-line bg-app-surface px-4 py-3 lg:hidden"
              id="admin-mobile-menu"
            >
              <div className="grid gap-1">
                {navItems.slice(0, 2).map(({ href, label, icon: Icon, active }) => (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-app-md px-3 text-sm font-medium transition",
                      active
                        ? "bg-app-brand-soft text-app-brand-ink"
                        : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"
                    )}
                    href={href}
                    key={href}
                    onClick={() => setMenuOpen(false)}
                  >
                    <Icon aria-hidden="true" className="size-[18px]" />
                    <span>{label}</span>
                  </Link>
                ))}
                <div>
                  <button
                    aria-controls="admin-mobile-accounts-menu"
                    aria-expanded={accountsOpen || accountsActive}
                    className={cn("flex min-h-11 w-full items-center gap-3 rounded-app-md px-3 text-left text-sm font-medium", accountsActive ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted")}
                    onClick={() => setAccountsOpen((open) => !open)}
                    type="button"
                  >
                    <UsersRound className="size-[18px]" />Contas<ChevronDown className={`ml-auto size-4 transition ${accountsOpen || accountsActive ? "rotate-180" : ""}`} />
                  </button>
                  {(accountsOpen || accountsActive) && <div id="admin-mobile-accounts-menu" className="mt-1 grid gap-1 pl-6">
                    <Link href="/admin/organizadores" className="flex min-h-10 items-center gap-3 rounded-app-md px-3 text-sm text-app-ink-muted hover:bg-app-surface-muted" onClick={() => setMenuOpen(false)}><Building2 className="size-4" />Organizadores</Link>
                    <Link href="/admin/convidados" className="flex min-h-10 items-center gap-3 rounded-app-md px-3 text-sm text-app-ink-muted hover:bg-app-surface-muted" onClick={() => setMenuOpen(false)}><UserRound className="size-4" />Convidados</Link>
                  </div>}
                </div>
                {navItems.slice(2).map(({ href, label, icon: Icon, active }) => (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-app-md px-3 text-sm font-medium transition",
                      active
                        ? "bg-app-brand-soft text-app-brand-ink"
                        : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"
                    )}
                    href={href}
                    key={href}
                    onClick={() => setMenuOpen(false)}
                  >
                    <Icon aria-hidden="true" className="size-[18px]" />
                    <span>{label}</span>
                  </Link>
                ))}
                
                <button
                  className="flex min-h-11 items-center gap-3 rounded-app-md px-3 text-left text-sm font-medium text-app-ink-muted transition hover:bg-app-danger-soft hover:text-app-danger-ink disabled:opacity-60"
                  disabled={loggingOut}
                  onClick={() => {
                    setMenuOpen(false);
                    void logout();
                  }}
                  type="button"
                >
                  <LogOut aria-hidden="true" className="size-[18px]" />
                  <span>
                    {loggingOut ? "Encerrando sessão..." : "Sair da conta"}
                  </span>
                </button>
              </div>
            </nav>
          )}
        </header>

        <div data-dashboard-content className="min-w-0 flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
      </div>
      <nav data-dashboard-quick-nav aria-label="Navegação rápida administrativa"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-5 rounded-[1.5rem] border border-app-line bg-app-surface/95 p-1.5 shadow-app-lg backdrop-blur-xl lg:hidden print:hidden">
        {mobileNavItems.map(({ href, label, icon: Icon, active }) => (
          <Link key={href} href={href} aria-label={label} aria-current={active ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.1rem] px-1 text-[9px] font-semibold ${active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`}>
            <Icon size={17} aria-hidden="true" /><span className="max-w-full truncate">{label === "Visão geral" ? "Início" : label === "Central de Ajuda" ? "Ajuda" : label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
