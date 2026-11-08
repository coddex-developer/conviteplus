"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ChevronDown,
  LayoutDashboard,
  LogIn,
  LogOut,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";

type Props = {
  className?: string;
  tagline?: string;
  onLogout?: () => void;
};

type GuestSession = {
  name: string;
  email: string | null;
  googlePicture: string | null;
};

export function PublicNavbar({
  className = "",
  tagline,
  onLogout,
}: Props) {
  const [sessionState, setSessionState] = useState<
    "checking" | "signed-in" | "signed-out"
  >("checking");
  const [guest, setGuest] = useState<GuestSession | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch("/api/guest/auth/session", {
        cache: "no-store",
        signal: controller.signal,
      })
        .then(async (response) => {
          if (response.ok) {
            const account = (await response.json()) as GuestSession;
            setGuest(account);
            setSessionState("signed-in");
            return;
          }
          if (response.status === 401) {
            setSessionState("signed-out");
            return;
          }
          throw new Error("Não foi possível verificar sua sessão.");
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setSessionState("signed-out");
          toast.error("Não foi possível verificar sua sessão", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        });
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, []);

  async function logout() {
    setSigningOut(true);
    try {
      const response = await fetch("/api/guest/auth/session", {
        method: "DELETE",
      });
      if (!response.ok) {
        const result = (await response.json()) as { message?: string };
        throw new Error(result.message ?? "Não foi possível encerrar a sessão.");
      }
      setSessionState("signed-out");
      setMenuOpen(false);
      onLogout?.();
      toast.success("Você saiu da sua conta");
    } catch (error) {
      toast.error("Não foi possível sair", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <header
      className={`relative z-40 flex items-center justify-between gap-4 ${className}`}
    >
      <Link
        aria-label="ConvitePlus, página inicial"
        className="flex min-w-0 items-center gap-3"
        href="/"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground shadow-sm shadow-primary/20">
          C+
        </span>
        <span className="truncate font-heading text-lg font-semibold tracking-tight">
          ConvitePlus
        </span>
      </Link>

      {tagline && (
        <span className="hidden rounded-full border border-border/80 bg-background/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm md:inline-flex">
          {tagline}
        </span>
      )}

      <div className="relative shrink-0">
        {sessionState === "signed-in" ? (
          <>
            <button
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Menu da conta"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-primary/15 bg-primary/5 px-3 text-sm font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => setMenuOpen((open) => !open)}
              type="button"
            >
              {guest?.googlePicture ? (
                <span
                  aria-label={`Foto do perfil de ${guest.name || "convidado"}`}
                  className="size-7 rounded-full border border-primary/20 bg-cover bg-center"
                  role="img"
                  style={{
                    backgroundImage: `url(${JSON.stringify(guest.googlePicture)})`,
                  }}
                />
              ) : (
                <UserRound className="size-[18px]" />
              )}
              <span className="hidden max-w-32 truncate sm:inline">
                {guest?.name || "Minha conta"}
              </span>
              <ChevronDown
                className={`size-4 transition-transform ${
                  menuOpen ? "rotate-180" : ""
                }`}
              />
            </button>
            {menuOpen && (
              <nav
                aria-label="Menu da conta"
                className="absolute top-full right-0 mt-2 grid w-56 gap-1 rounded-2xl border border-border/70 bg-popover p-2 text-popover-foreground shadow-xl shadow-primary/10"
                role="menu"
              >
                <Link
                  className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition hover:bg-muted"
                  href="/guest/dashboard"
                  onClick={() => setMenuOpen(false)}
                  role="menuitem"
                >
                  <LayoutDashboard className="size-[18px] text-primary" />
                  Acessar dashboard
                </Link>
                <button
                  className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-60"
                  disabled={signingOut}
                  onClick={() => void logout()}
                  role="menuitem"
                  type="button"
                >
                  <LogOut className="size-[18px]" />
                  {signingOut ? "Saindo..." : "Sair"}
                </button>
              </nav>
            )}
          </>
        ) : (
          <Link
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border/80 bg-background/80 px-3 text-sm font-semibold text-muted-foreground shadow-sm transition hover:border-primary/20 hover:bg-primary/5 hover:text-primary"
            href="/guest/login"
          >
            <LogIn className="size-[18px]" />
            Entrar
          </Link>
        )}
      </div>
    </header>
  );
}
