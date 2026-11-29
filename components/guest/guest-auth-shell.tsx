import Link from "next/link";
import { ReactNode } from "react";
import Image from "next/image";

/**
 * Estrutura das telas de acesso do convidado (`/convidado/entrar` e
 * `/convidado/entrar/codigo`).
 *
 * O shell do fluxo de convite (`GuestCodePageShell`) permanece intacto para
 * preservar `/convite/[id]/codigo`.
 */
export function GuestAuthShell({ children, organizer = false }: { children: ReactNode; organizer?: boolean }) {
  return (
    <main className="relative isolate grid min-h-screen overflow-hidden bg-app-canvas text-app-ink lg:grid-cols-[minmax(0,1.05fr)_minmax(28rem,0.95fr)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div className="absolute -top-32 left-[12%] size-[28rem] rounded-full bg-app-brand-soft/65 blur-3xl" />
        <div className="absolute bottom-[-12rem] left-[24%] size-[24rem] rounded-full bg-app-accent-soft/55 blur-3xl" />
      </div>

      <section className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex xl:p-16">
        <Link className="relative flex w-fit items-center gap-3" href="/">
          <span className="grid size-11 place-items-center rounded-full bg-app-surface shadow-app-sm">
            <Image src="/images/logoIcon.ico" alt="" width={30} height={30} className="size-8 rounded-xl" />
          </span>
          <span>
            <span className="block font-heading text-lg font-semibold">ConvitePlus</span>
            <span className="block text-xs text-app-ink-muted">{organizer ? "Espaço do organizador" : "Espaço do convidado"}</span>
          </span>
        </Link>
        <div className="relative max-w-xl pb-10">
          <p className="text-xs font-semibold tracking-[0.18em] text-app-brand-ink uppercase">
            {organizer ? "Convites que ficam prontos" : "Tudo perto de você"}
          </p>
          <h2 className="mt-5 font-heading text-5xl leading-[1.02] font-semibold tracking-tight xl:text-6xl">
            {organizer ? "Organize cada detalhe." : "Celebre sem perder a presença."}
          </h2>
          <p className="mt-5 max-w-md text-base leading-7 text-app-ink-muted">
            {organizer ? "Crie experiências, acompanhe respostas e mantenha sua equipe sincronizada." : "Acompanhe convites, confirme presença e veja tudo sobre os próximos encontros."}
          </p>
        </div>
        <p className="relative text-xs text-app-ink-muted">ConvitePlus · Momentos bem cuidados</p>
      </section>

      <section className="flex min-h-screen items-center justify-center px-4 py-8 sm:px-8 lg:border-l lg:border-app-line lg:bg-app-surface/55 lg:px-12">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-between gap-3 lg:hidden">
          <Link className="flex items-center gap-2.5" href="/">
            <span className="grid size-10 place-items-center rounded-full bg-app-surface shadow-app-xs">
              <Image src="/images/logoIcon.ico" alt="" width={28} height={28} className="size-7 rounded-lg" />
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

        <div className="cp-enter rounded-[1.75rem] border border-app-line bg-app-surface p-6 shadow-app-md sm:p-8">
          {children}
        </div>

        <p className="mt-5 text-center text-xs text-app-ink-muted">
          {organizer ? "Área do organizador" : "Sua área de convidado, simples e segura."}
        </p>
        </div>
      </section>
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
