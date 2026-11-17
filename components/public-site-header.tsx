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
import { cn } from "cn";
import { buttonVariants } from "@/components/ui/button";

type GuestSession = {
  name: string;
  email: string | null;
  googlePicture: string | null;
};

type PublicSiteHeaderProps = {
  /** Exibe os atalhos de âncoras usados na página inicial. */
  showSectionLinks?: boolean;
  className?: string;
  /** Chamado depois de encerrar a sessão, para a página limpar seu estado. */
  onLogout?: () => void;
};

const sectionLinks = [
  { href: "#events", label: "Eventos" },
  { href: "#benefits", label: "Benefícios" },
  { href: "#about", label: "Sobre" },
];

/**
 * Cabeçalho das páginas públicas redesenhadas.
 *
 * O fluxo preservado do convite (`/convite/[id]`) continua usando
 * `@/components/public-navbar`, que não é afetado por este componente.
 */
export function PublicSiteHeader({
  showSectionLinks = false,
  className,
  onLogout,
}: PublicSiteHeaderProps) {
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
        .catch(() => {
          if (controller.signal.aborted) return;
          setSessionState("signed-out");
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
      setGuest(null);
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
        "sticky top-0 z-40 border-b border-app-line/80 bg-app-canvas/85 backdrop-blur-xl",
        className
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          aria-label="ConvitePlus, página inicial"
          className="flex min-w-0 items-center gap-2.5"
          href="/"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-app-md bg-app-brand text-xs font-bold text-app-brand-fg shadow-app-xs">
            C+
          </span>
          <span className="truncate font-heading text-lg font-semibold tracking-tight text-app-ink">
            ConvitePlus
          </span>
        </Link>

        {showSectionLinks ? (
          <nav
            aria-label="Navegação da página"
            className="hidden items-center gap-7 text-sm font-medium text-app-ink-muted md:flex"
          >
            {sectionLinks.map((link) => (
              <a
                className="transition-colors hover:text-app-ink"
                href={link.href}
                key={link.href}
              >
                {link.label}
              </a>
            ))}
          </nav>
        ) : null}

        <div className="relative flex shrink-0 items-center gap-2">
          {sessionState === "checking" ? (
            <span
              aria-hidden="true"
              className="h-9 w-24 animate-pulse rounded-app-md bg-app-surface-muted"
            />
          ) : sessionState === "signed-in" ? (
            <>
              <button
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Menu da conta"
                className="inline-flex h-9 items-center gap-2 rounded-app-md border border-app-line bg-app-surface px-2.5 text-sm font-medium text-app-ink shadow-app-xs transition hover:bg-app-surface-muted"
                onClick={() => setMenuOpen((open) => !open)}
                type="button"
              >
                {guest?.googlePicture ? (
                  <span
                    aria-label={`Foto do perfil de ${guest.name || "convidado"}`}
                    className="size-6 rounded-full bg-cover bg-center"
                    role="img"
                    style={{
                      backgroundImage: `url(${JSON.stringify(guest.googlePicture)})`,
                    }}
                  />
                ) : (
                  <UserRound className="size-4 text-app-ink-muted" />
                )}
                <span className="hidden max-w-28 truncate sm:inline">
                  {guest?.name || "Minha conta"}
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 text-app-ink-muted transition-transform",
                    menuOpen && "rotate-180"
                  )}
                />
              </button>
              {menuOpen ? (
                <nav
                  aria-label="Menu da conta"
                  className="absolute top-full right-0 z-50 mt-2 grid w-56 gap-1 rounded-app-xl border border-app-line bg-app-surface p-2 shadow-app-md"
                  role="menu"
                >
                  <Link
                    className="flex min-h-10 items-center gap-3 rounded-app-md px-3 text-sm font-medium text-app-ink transition hover:bg-app-surface-muted"
                    href="/guest/dashboard"
                    onClick={() => setMenuOpen(false)}
                    role="menuitem"
                  >
                    <LayoutDashboard className="size-4 text-app-brand" />
                    Acessar dashboard
                  </Link>
                  <button
                    className="flex min-h-10 items-center gap-3 rounded-app-md px-3 text-left text-sm font-medium text-app-ink-muted transition hover:bg-app-surface-muted hover:text-app-ink disabled:opacity-60"
                    disabled={signingOut}
                    onClick={() => void logout()}
                    role="menuitem"
                    type="button"
                  >
                    <LogOut className="size-4" />
                    {signingOut ? "Saindo..." : "Sair"}
                  </button>
                </nav>
              ) : null}
            </>
          ) : (
            <>
              <Link
                className="hidden h-9 items-center gap-1.5 rounded-app-md px-3 text-sm font-medium text-app-ink-muted transition-colors hover:bg-app-surface-muted hover:text-app-ink sm:inline-flex"
                href="/guest/login"
              >
                <LogIn className="size-4" />
                Entrar
              </Link>
              <Link
                className={cn(buttonVariants({ size: "sm" }), "h-9 px-3.5")}
                href="/guest/dashboard"
              >
                Minha área
              </Link>
            </>
          )}
        </div>
      </div>

      {showSectionLinks ? (
        <nav
          aria-label="Navegação da página"
          className="flex items-center gap-6 overflow-x-auto border-t border-app-line/70 px-4 py-2 text-xs font-medium whitespace-nowrap text-app-ink-muted sm:px-6 md:hidden"
        >
          {sectionLinks.map((link) => (
            <a
              className="transition-colors hover:text-app-ink"
              href={link.href}
              key={link.href}
            >
              {link.label}
            </a>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
