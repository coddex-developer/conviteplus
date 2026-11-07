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

export function AdminDashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const onDashboard = pathname === "/dashboard" || pathname.startsWith("/dashboard/events");
  const onSettings = pathname.startsWith("/dashboard/settings");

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

  const navLinkClass = (active: boolean) =>
    `group inline-flex min-h-11 items-center gap-2.5 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
      active
        ? "bg-primary text-primary-foreground shadow-sm shadow-primary/20"
        : "text-muted-foreground hover:bg-muted hover:text-foreground"
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 shadow-sm shadow-primary/[0.03] backdrop-blur-xl print:hidden supports-backdrop-filter:bg-background/75">
        <div className="mx-auto flex h-[72px] w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            aria-label="ConvitePlus, início do painel administrativo"
            className="group flex min-w-0 items-center gap-3 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            href="/dashboard"
            onClick={() => setMenuOpen(false)}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary/80 text-sm font-bold text-primary-foreground shadow-md shadow-primary/20 transition-transform group-hover:scale-[1.03]">
              C+
            </span>
            <span className="min-w-0">
              <span className="block truncate font-heading text-base font-semibold tracking-tight sm:text-lg">
                ConvitePlus
              </span>
              <span className="hidden text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase sm:block">
                Painel administrativo
              </span>
            </span>
          </Link>

          <nav
            aria-label="Navegação administrativa"
            className="hidden items-center gap-1 rounded-2xl border border-border/70 bg-card/70 p-1 md:flex"
          >
            <Link
              aria-current={onDashboard ? "page" : undefined}
              className={navLinkClass(onDashboard)}
              href="/dashboard"
            >
              <LayoutDashboard aria-hidden="true" className="size-[17px]" />
              <span>Visão geral</span>
            </Link>
            <Link
              aria-current={onSettings ? "page" : undefined}
              className={navLinkClass(onSettings)}
              href="/dashboard/settings"
            >
              <Settings2 aria-hidden="true" className="size-[17px]" />
              <span>Configurações</span>
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <AdminNotificationBell />
            <button
              aria-label={loggingOut ? "Encerrando sessão" : "Sair da conta"}
              className="hidden h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 lg:inline-flex"
              disabled={loggingOut}
              onClick={logout}
              type="button"
            >
              <LogOut aria-hidden="true" className="size-[17px]" />
              <span>{loggingOut ? "Saindo..." : "Sair"}</span>
            </button>
            <button
              aria-expanded={menuOpen}
              aria-controls="admin-mobile-menu"
              aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
              className="inline-flex size-11 items-center justify-center rounded-xl border border-border/70 bg-card text-muted-foreground transition hover:border-primary/30 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary md:hidden"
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
            id="admin-mobile-menu"
            aria-label="Menu administrativo"
            className="border-t border-border/70 bg-background/95 px-4 py-4 shadow-lg shadow-primary/[0.06] backdrop-blur-xl md:hidden"
          >
            <div className="mx-auto grid max-w-7xl gap-2">
              <Link
                aria-current={onDashboard ? "page" : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  onDashboard
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                href="/dashboard"
                onClick={() => setMenuOpen(false)}
              >
                <LayoutDashboard aria-hidden="true" className="size-[18px]" />
                <span>Visão geral e eventos</span>
              </Link>
              <Link
                aria-current={onSettings ? "page" : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  onSettings
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                href="/dashboard/settings"
                onClick={() => setMenuOpen(false)}
              >
                <Settings2 aria-hidden="true" className="size-[18px]" />
                <span>Configurações</span>
              </Link>
              <Link
                className="flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                href="/"
                onClick={() => setMenuOpen(false)}
              >
                <ArrowUpRight aria-hidden="true" className="size-[18px]" />
                <span>Ver site público</span>
              </Link>
              <button
                className="flex min-h-12 items-center gap-3 rounded-xl px-3.5 text-left text-sm font-semibold text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60"
                disabled={loggingOut}
                onClick={logout}
                type="button"
              >
                <LogOut aria-hidden="true" className="size-[18px]" />
                <span>{loggingOut ? "Encerrando sessão..." : "Sair da conta"}</span>
              </button>
            </div>
          </nav>
        )}
      </header>
      {children}
    </>
  );
}
