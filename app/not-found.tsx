import { BrandLogo } from "@/components/brand-logo";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarHeart, Sparkles } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Página não encontrada | ConvitePlus",
  description:
    "Não encontramos essa página, mas você ainda pode descobrir eventos especiais na ConvitePlus.",
};

function PartyIllustration() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex aspect-square w-full max-w-[19rem] items-center justify-center sm:max-w-[21rem]"
    >
      <div className="absolute inset-[6%] rounded-full border border-dashed border-app-brand/25" />
      <div className="absolute inset-[16%] rounded-full bg-app-brand-soft" />

      <Sparkles className="absolute top-[12%] left-[18%] size-7 text-app-accent" />
      <Sparkles className="absolute top-[26%] right-[10%] size-5 text-app-brand/60" />
      <Sparkles className="absolute right-[16%] bottom-[12%] size-6 text-app-accent/70" />
      <span className="absolute top-[19%] right-[22%] size-3 rotate-12 rounded-app-xs bg-app-warning" />
      <span className="absolute bottom-[23%] left-[22%] size-2.5 -rotate-12 rounded-full bg-app-accent/60" />
      <span className="absolute top-[47%] left-[7%] size-2 rotate-45 rounded-app-xs bg-app-brand/40" />

      <div className="relative flex size-[54%] rotate-[-5deg] items-center justify-center rounded-app-2xl border border-app-line bg-app-surface shadow-app-lg">
        <div className="absolute inset-2 rounded-app-xl border border-dashed border-app-brand/20" />
        <div className="flex flex-col items-center text-app-brand">
          <CalendarHeart className="size-14 sm:size-16" strokeWidth={1.6} />
          <span className="mt-2 font-heading text-[10px] font-semibold tracking-[0.2em] uppercase">
            ConvitePlus
          </span>
        </div>
      </div>
    </div>
  );
}

export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-app-canvas px-4 py-12 text-app-ink sm:px-6">
      <div className="w-full max-w-5xl">
        <header className="mb-8 flex justify-center sm:mb-10">
          <Link
            aria-label="ConvitePlus, voltar para a página inicial"
            className="flex items-center gap-2.5 rounded-full border border-app-line bg-app-surface px-4 py-2 shadow-app-xs transition hover:border-app-brand/30"
            href="/"
          >
            <span className="flex size-8 items-center justify-center rounded-app-md bg-app-brand text-[11px] font-bold text-app-brand-fg"><BrandLogo width={32} height={32} icon alt="" className="size-full rounded-md p-1" /></span>
            <span className="font-heading text-base font-semibold tracking-tight">
              ConvitePlus
            </span>
          </Link>
        </header>

        <Card className="mx-auto grid max-w-4xl items-center gap-8 p-6 sm:grid-cols-[1fr_0.85fr] sm:gap-4 sm:p-10 lg:p-14">
          <section className="order-2 text-center sm:order-1 sm:text-left">
            <p className="inline-flex items-center gap-2 rounded-full border border-app-brand/20 bg-app-brand-soft px-3 py-1.5 text-[11px] font-semibold tracking-[0.16em] text-app-brand-ink uppercase">
              <span className="size-1.5 rounded-full bg-app-brand" />
              Página não encontrada
            </p>

            <p
              aria-hidden="true"
              className="mt-4 font-heading text-7xl leading-none font-bold tracking-[-0.06em] text-app-brand/10 sm:text-8xl"
            >
              404
            </p>

            <h1 className="mt-2 font-heading text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
              Parece que você se perdeu.
            </h1>
            <p className="mx-auto mt-4 max-w-md text-base leading-7 text-app-ink-muted sm:mx-0">
              Esta rota pode estar incorreta ou a página não existe mais. Que tal
              voltar e encontrar seu próximo momento especial?
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:justify-start">
              <Link className={buttonVariants({ size: "lg" })} href="/">
                <ArrowLeft className="size-4" />
                Voltar para o início
              </Link>
              <Link
                className={buttonVariants({ variant: "outline", size: "lg" })}
                href="/convidado/entrar"
              >
                Entrar na minha área
              </Link>
            </div>
          </section>

          <div className="order-1 mx-auto w-full max-w-sm sm:order-2">
            <PartyIllustration />
          </div>
        </Card>

        <p className="mt-6 text-center text-xs text-app-ink-muted">
          Um bom evento sempre encontra o caminho de volta.
        </p>
      </div>
    </main>
  );
}
