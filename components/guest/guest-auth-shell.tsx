import Link from "next/link";
import { ReactNode } from "react";

/**
 * Estrutura das telas de acesso do convidado (`/convidado/entrar` e
 * `/convidado/entrar/codigo`).
 *
 * O shell do fluxo de convite (`GuestCodePageShell`) permanece intacto para
 * preservar `/convite/[id]/codigo`.
 */
export function GuestAuthShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-app-canvas px-4 py-10 text-app-ink sm:px-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="absolute -top-40 left-1/2 size-[32rem] -translate-x-1/2 rounded-full bg-app-brand-soft/70 blur-3xl" />
        <div className="absolute right-[-6rem] bottom-[-14rem] size-[24rem] rounded-full bg-app-accent-soft/60 blur-3xl" />
      </div>

      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between gap-3">
          <Link className="flex items-center gap-2.5" href="/">
            <span className="flex size-9 items-center justify-center rounded-app-md bg-app-brand text-xs font-bold text-app-brand-fg shadow-app-xs">
              C+
            </span>
            <span className="font-heading text-base font-semibold tracking-tight">
              ConvitePlus
            </span>
          </Link>
          <Link
            className="text-xs font-medium text-app-ink-muted transition hover:text-app-ink"
            href="/"
          >
            Ver eventos
          </Link>
        </div>

        <div className="rounded-app-2xl border border-app-line bg-app-surface p-6 shadow-app-md sm:p-8">
          {children}
        </div>

        <p className="mt-5 text-center text-xs text-app-ink-muted">
          Sua área de convidado, simples e segura.
        </p>
      </div>
    </main>
  );
}

export function GuestAuthLoading({ label }: { label: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-app-canvas px-4">
      <p className="text-sm text-app-ink-muted" role="status">
        {label}
      </p>
    </main>
  );
}
