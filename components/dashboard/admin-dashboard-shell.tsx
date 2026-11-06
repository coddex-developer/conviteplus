"use client";

import { AdminNotificationBell } from "@/components/dashboard/admin-notification-bell";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

function DashboardIcon({ kind }: { kind: "home" | "settings" | "logout" | "menu" | "close" }) {
  const paths = {
    home: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v11h14V9M9 20v-6h6v6" />
      </>
    ),
    settings: (
      <>
        <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
        <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z" />
      </>
    ),
    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
      </>
    ),
    menu: <path d="M4 6h16M4 12h16M4 18h16" />,
    close: <path d="m6 6 12 12M18 6 6 18" />,
  };

  return (
    <svg
      aria-hidden="true"
      className="size-[18px] shrink-0"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
    >
      {paths[kind]}
    </svg>
  );
}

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

  const dashboardClass = onDashboard
    ? "bg-primary/10 text-primary"
    : "text-muted-foreground hover:bg-muted hover:text-foreground";
  const settingsClass = onSettings
    ? "bg-primary/10 text-primary"
    : "text-muted-foreground hover:bg-muted hover:text-foreground";

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 shadow-sm shadow-primary/[0.03] backdrop-blur-xl print:hidden">
        <div className="mx-auto flex h-[68px] w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link aria-label="ConvitePlus, início" className="flex min-w-0 items-center gap-3" href="/dashboard">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground shadow-sm shadow-primary/20">
              C+
            </span>
            <span className="truncate font-heading text-base font-semibold tracking-tight sm:text-lg">
              ConvitePlus
            </span>
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold tracking-wide text-primary sm:inline-flex">
              ADMIN
            </span>
          </Link>

          <nav aria-label="Navegação administrativa" className="hidden h-full items-center gap-1 sm:flex">
            <Link
              aria-current={onDashboard ? "page" : undefined}
              className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${dashboardClass}`}
              href="/dashboard"
            >
              <DashboardIcon kind="home" />
              Dashboard
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <AdminNotificationBell />
            <Link
              aria-current={onSettings ? "page" : undefined}
              aria-label="Configurações do administrador"
              className={`hidden h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition sm:inline-flex ${settingsClass}`}
              href="/dashboard/settings"
              title="Configurações"
            >
              <DashboardIcon kind="settings" />
              <span className="hidden lg:inline">Configurações</span>
            </Link>
            <button
              className="hidden h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground sm:inline-flex"
              disabled={loggingOut}
              onClick={logout}
              type="button"
            >
              <DashboardIcon kind="logout" />
              <span className="hidden lg:inline">{loggingOut ? "Saindo..." : "Sair"}</span>
            </button>
            <button
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
              className="inline-flex size-10 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground sm:hidden"
              onClick={() => setMenuOpen((open) => !open)}
              type="button"
            >
              <DashboardIcon kind={menuOpen ? "close" : "menu"} />
            </button>
          </div>
        </div>

        {menuOpen && (
          <nav
            aria-label="Menu administrativo"
            className="border-t border-border/70 bg-background px-4 py-3 shadow-lg shadow-primary/[0.03] sm:hidden"
          >
            <div className="mx-auto grid max-w-7xl gap-1">
              <Link
                aria-current={onDashboard ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition ${dashboardClass}`}
                href="/dashboard"
                onClick={() => setMenuOpen(false)}
              >
                <DashboardIcon kind="home" />
                Dashboard e eventos
              </Link>
              <Link
                aria-current={onSettings ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition ${settingsClass}`}
                href="/dashboard/settings"
                onClick={() => setMenuOpen(false)}
              >
                <DashboardIcon kind="settings" />
                Configurações
              </Link>
              <Link
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
                href="/"
                onClick={() => setMenuOpen(false)}
              >
                Ver eventos públicos
              </Link>
              <button
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60"
                disabled={loggingOut}
                onClick={logout}
                type="button"
              >
                <DashboardIcon kind="logout" />
                {loggingOut ? "Saindo..." : "Sair"}
              </button>
            </div>
          </nav>
        )}
      </header>
      {children}
    </>
  );
}
