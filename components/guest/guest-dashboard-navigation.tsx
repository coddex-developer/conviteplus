
"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  ChevronRight,
  LogOut,
  MapPin,
  Menu,
  Settings2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { GuestNotificationBell } from "@/components/guest/guest-notification-bell";
import Image from "next/image";

export function GuestDashboardNavigation() {
  const router = useRouter();
  const pathname = usePathname();

  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);

    try {
      const response = await fetch("/api/guest/auth/session", {
        method: "DELETE",
      });

      if (!response.ok) {
        const result = (await response.json()) as {
          message?: string;
        };

        throw new Error(
          result.message ?? "Não foi possível encerrar a sessão."
        );
      }

      router.replace("/convidado/entrar");
    } catch (error) {
      toast.error("Não foi possível sair", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setLoggingOut(false);
    }
  }

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <>
    <header className="sticky top-0 z-40 border-b border-app-line bg-app-canvas/85 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          aria-label="ConvitePlus, área do convidado"
          className="flex min-w-0 items-center gap-3"
          href="/convidado"
          onClick={closeMenu}
        >
          <Image
            alt="logo-icon"
            width={720}
            height={720}
            className="w-20 rounded bg-transparent"
            src="/images/logo.png"
          />
        </Link>

        <div className="flex shrink-0 items-center gap-2">
          {pathname !== "/convidado/notificacoes" && <GuestNotificationBell />}

          <button
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            className="inline-flex size-11 items-center justify-center rounded-full border border-app-line bg-app-surface text-app-ink-muted shadow-app-xs transition hover:bg-app-surface-muted hover:text-app-ink"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            {menuOpen ? (
              <X className="size-5" />
            ) : (
              <Menu className="size-5" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Menu do convidado"
          className="cp-popover-enter max-h-[calc(100dvh-68px-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain border-t border-app-line bg-app-surface px-4 py-3 shadow-app-md"
        >
          <div className="mx-auto grid max-w-7xl gap-1 sm:grid-cols-2 lg:grid-cols-5">
            <Link
              className="flex min-h-11 items-center gap-3 rounded-full px-3 text-left text-sm font-semibold text-app-ink-muted transition hover:bg-app-surface-muted hover:text-app-ink"
              href="/convidado/convites"
              onClick={closeMenu}
            >
              <CalendarDays className="size-[18px]" />
              Meus eventos
            </Link>

            <Link
              className="flex min-h-11 items-center gap-3 rounded-full px-3 text-left text-sm font-semibold text-app-ink-muted transition hover:bg-app-surface-muted hover:text-app-ink"
              href="/convidado/conta" onClick={closeMenu}
            >
              <Settings2 className="size-[18px]" />
              Minha conta
            </Link>
            <Link className="flex min-h-11 items-center gap-3 rounded-full px-3 text-sm font-medium text-app-ink-muted hover:bg-app-surface-muted"
              href="/convidado/notificacoes" onClick={closeMenu}>
              <Bell className="size-[18px]" />
              Notificações
            </Link>

            <Link
              className="flex min-h-11 items-center gap-3 rounded-full px-3 text-sm font-medium text-app-ink-muted transition hover:bg-app-surface-muted hover:text-app-ink"
              href="/"
              onClick={closeMenu}
            >
              <MapPin className="size-[18px]" />
              Ver eventos públicos
              <ChevronRight className="ml-auto size-4" />
            </Link>

            <button
              className="flex min-h-11 items-center gap-3 rounded-full px-3 text-left text-sm font-medium text-app-ink-muted transition hover:bg-app-surface-muted hover:text-app-ink disabled:cursor-not-allowed disabled:opacity-60"
              disabled={loggingOut}
              onClick={() => {
                closeMenu();
                void logout();
              }}
              type="button"
            >
              <LogOut className="size-[18px]" />
              {loggingOut ? "Saindo..." : "Sair"}
            </button>
          </div>
        </nav>
      )}
    </header>
    <nav data-dashboard-quick-nav aria-label="Navegação rápida do convidado"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 rounded-[1.5rem] border border-app-line bg-app-surface/95 p-1.5 shadow-app-lg backdrop-blur-xl lg:hidden print:hidden">
      {[
        { href: "/convidado", label: "Início", icon: CalendarDays },
        { href: "/convidado/convites", label: "Convites", icon: CalendarDays },
        { href: "/convidado/notificacoes", label: "Avisos", icon: Bell },
        { href: "/convidado/conta", label: "Conta", icon: Settings2 },
      ].map(({ href, label, icon: Icon }) => {
        const active = pathname === href || (href !== "/convidado" && pathname.startsWith(href + "/"));
        return <Link key={href} href={href} aria-current={active ? "page" : undefined} aria-label={label}
          className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.1rem] px-1 text-[10px] font-semibold ${active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`}>
          <Icon size={17} aria-hidden="true" /><span>{label}</span>
        </Link>;
      })}
    </nav>
    </>
  );
}
