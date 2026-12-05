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
import Image from "next/image";
import { cn } from "cn";

type Props = {
  className?: string;
  tagline?: string;
  onLogout?: () => void;
  loginReturnTo?: string;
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
  loginReturnTo,
}: Props) {
  const [sessionState, setSessionState] = useState<
    "checking" | "signed-in" | "signed-out"
  >("checking");
  const [guest, setGuest] = useState<GuestSession | null>(null);
  const [organizerSignedIn, setOrganizerSignedIn] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const loginHref = loginReturnTo
    ? `/convidado/entrar?next=${encodeURIComponent(loginReturnTo)}`
    : "/convidado/entrar";

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/organizador/auth", { cache: "no-store", signal: controller.signal })
      .then((response) => { if (response.ok) setOrganizerSignedIn(true); })
      .catch(() => {});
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
      className={cn(
        "sticky top-0 z-40 flex h-16 items-center justify-between border-b border-app-line/80 bg-app-canvas/88 px-4 backdrop-blur-xl sm:px-6",
        className
      )}
    >
      <Link
        aria-label="ConvitePlus, página inicial"
        className="flex min-w-0 items-center gap-3"
        href="/"
      >
        <Image alt="logo-icon" width={720} height={720} className="w-20 rounded bg-transparent" src={'/images/logo.png'}/>
      </Link>

      {tagline && (
        <span className="hidden rounded-full border border-app-line bg-app-surface px-3 py-1.5 text-xs font-medium text-app-ink-muted shadow-app-xs md:inline-flex">
          {tagline}
        </span>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-2 px-2 sm:gap-4">
        {organizerSignedIn && <Link href="/organizador" className="inline-flex min-h-11 items-center rounded-full px-2 text-xs font-semibold text-app-brand-ink sm:text-sm">Organizador</Link>}
        <Link href="/ajuda" className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-app-ink-muted transition hover:bg-app-surface-muted hover:text-app-ink">Ajuda</Link>
        <div className="relative shrink-0">
        {sessionState === "signed-in" ? (
          <>
            <button
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Menu da conta"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-app-line bg-app-surface px-3 text-sm font-semibold text-app-brand-ink shadow-app-xs transition hover:bg-app-brand-soft"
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
                className="cp-popover-enter absolute top-full right-0 mt-2 grid w-56 gap-1 rounded-[1.25rem] border border-app-line bg-app-surface p-2 text-app-ink shadow-app-lg"
                role="menu"
              >
                <Link
                  className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition hover:bg-muted"
                  href="/convidado"
                  onClick={() => setMenuOpen(false)}
                  role="menuitem"
                >
                  <LayoutDashboard className="size-[18px] text-primary" />
                  Área do convidado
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
            className="inline-flex h-10 items-center gap-2 rounded-full border border-app-line bg-app-surface px-3 text-sm font-semibold text-app-ink-muted shadow-app-xs transition hover:bg-app-brand-soft hover:text-app-brand-ink"
            href={loginHref}
          >
            <LogIn className="size-[18px]" />
            Minha área
          </Link>
        )}
        </div>
      </div>
    </header>
  );
}
