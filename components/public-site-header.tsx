"use client";

import Link from "next/link";
import { cn } from "cn";
import { PublicAccountAccess } from "@/components/public-account-access";
import Image from "next/image";

type PublicSiteHeaderProps = {
  /** Exibe os atalhos de âncoras usados na página inicial. */
  showSectionLinks?: boolean;
  className?: string;
  /** Chamado depois de encerrar a sessão, para a página limpar seu estado. */
  onLogout?: () => void;
};

const sectionLinks = [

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
  return (
    <header
      className={cn(
        "sticky top-0 z-40 border-b border-app-line/80 bg-app-canvas/85 backdrop-blur-xl",
        className
      )}
    >
      <div 
      className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        <Link
          aria-label="ConvitePlus, página inicial"
          className="flex min-w-0 items-center gap-2.5"
          href="/"
        >
          <Image alt="logo-icon" width={720} height={720} className="w-20 rounded bg-transparent" src={'/images/logo.png'}/>
        </Link>

        {showSectionLinks ? (
          <nav
            aria-label="Navegação da página"
            className="hidden items-center gap-7 text-sm font-medium text-app-ink-muted lg:flex"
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

        <PublicAccountAccess onGuestLogout={onLogout} />
      </div>

      {showSectionLinks ? (
        <nav
          aria-label="Navegação da página"
          className="hidden items-center gap-6 overflow-x-auto border-t border-app-line/70 px-4 py-2 text-xs font-medium whitespace-nowrap text-app-ink-muted sm:px-6 md:hidden"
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
