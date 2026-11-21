"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  ChevronRight,
  LogOut,
  MapPin,
  Menu,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { GuestNotificationBell } from "@/components/guest/guest-notification-bell";

export function GuestDashboardNavigation() {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/guest/auth/session", {
        method: "DELETE",
      });
      if (!response.ok) {
        const result = (await response.json()) as { message?: string };
        throw new Error(result.message ?? "Não foi possível encerrar a sessão.");
      }
      router.replace("/guest/login");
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
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 shadow-sm shadow-primary/[0.03] backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          aria-label="ConvitePlus, área do convidado"
          className="flex min-w-0 items-center gap-3"
          href="/guest/dashboard"
          onClick={closeMenu}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground shadow-sm shadow-primary/20">
            C+
          </span>
          <span className="truncate font-heading text-base font-semibold tracking-tight sm:text-lg">
            ConvitePlus
          </span>
          <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold tracking-wide text-primary sm:inline-flex">
            CONVIDADO
          </span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <GuestNotificationBell />
          <button
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            className="inline-flex size-10 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <nav
          aria-label="Menu do convidado"
          className="border-t border-border/70 bg-background px-4 py-3 shadow-lg shadow-primary/[0.03]"
        >
          <div className="mx-auto grid max-w-7xl gap-1 sm:grid-cols-2 lg:grid-cols-3">
            <Link
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
              href="/guest/dashboard#my-events"
              onClick={closeMenu}
            >
              <CalendarDays className="size-[18px]" />
              Meus eventos
            </Link>
            {/* <Link
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
              href="/"
              onClick={closeMenu}
            >
              <MapPin className="size-[18px]" />
              Ver eventos públicos
              <ChevronRight className="ml-auto size-4" />
            </Link> */}
            <button
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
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
  );
}
