"use client";

import { AdminNotificationBell } from "@/components/dashboard/admin-notification-bell";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowUpRight,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";

export function AdminDashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const onDashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/events");
  const onSettings = pathname.startsWith("/dashboard/settings");

  const navItems = [
    {
      href: "/dashboard",
      label: "Visão geral",
      icon: LayoutDashboard,
      active: onDashboard,
    },
    {
      href: "/dashboard/settings",
      label: "Configurações",
      icon: Settings2,
      active: onSettings,
    },
  ];

  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth", { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      router.replace("/login");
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
      "group flex min-h-10 items-center gap-2.5 rounded-app-md px-3 text-sm font-medium transition-colors",
      active
        ? "bg-app-brand text-app-brand-fg shadow-app-xs"
        : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"
    );

  return (
    <div className="app-scope min-h-screen bg-app-canvas text-app-ink lg:flex">
      <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col border-r border-app-line bg-app-surface lg:flex print:hidden">
        <div className="flex h-16 shrink-0 items-center border-b border-app-line px-5">
          <Link
            aria-label="ConvitePlus, início do painel administrativo"
            className="flex min-w-0 items-center gap-2.5"
            href="/dashboard"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-app-md bg-app-brand text-xs font-bold text-app-brand-fg shadow-app-xs">
              C+
            </span>
            <span className="min-w-0">
              <span className="block truncate font-heading text-base font-semibold tracking-tight">
                ConvitePlus
              </span>
              <span className="block text-[10px] font-semibold tracking-[0.16em] text-app-ink-muted uppercase">
                Painel administrativo
              </span>
            </span>
          </Link>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-5">
          <nav aria-label="Navegação administrativa" className="grid gap-1">
            {navItems.map(({ href, label, icon: Icon, active }) => (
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
            <Link
              className="flex min-h-10 items-center gap-2.5 rounded-app-md px-3 text-sm font-medium text-app-ink-muted transition-colors hover:bg-app-surface-muted hover:text-app-ink"
              href="/"
            >
              <ArrowUpRight aria-hidden="true" className="size-[18px]" />
              <span>Ver site público</span>
            </Link>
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

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-app-line bg-app-canvas/85 backdrop-blur-xl print:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                aria-label="ConvitePlus, início do painel administrativo"
                className="flex items-center gap-2.5 lg:hidden"
                href="/dashboard"
                onClick={() => setMenuOpen(false)}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-app-md bg-app-brand text-xs font-bold text-app-brand-fg shadow-app-xs">
                  C+
                </span>
                <span className="truncate font-heading text-base font-semibold tracking-tight">
                  ConvitePlus
                </span>
              </Link>
              <div className="hidden min-w-0 lg:block">
                <p className="text-[10px] font-semibold tracking-[0.16em] text-app-ink-muted uppercase">
                  Painel administrativo
                </p>
                <p className="truncate font-heading text-sm font-semibold">
                  {onSettings ? "Configurações" : "Visão geral"}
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
                {navItems.map(({ href, label, icon: Icon, active }) => (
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
                <Link
                  className="flex min-h-11 items-center gap-3 rounded-app-md px-3 text-sm font-medium text-app-ink-muted transition hover:bg-app-surface-muted hover:text-app-ink"
                  href="/"
                  onClick={() => setMenuOpen(false)}
                >
                  <ArrowUpRight aria-hidden="true" className="size-[18px]" />
                  <span>Ver site público</span>
                </Link>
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

        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}