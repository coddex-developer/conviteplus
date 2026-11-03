import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Página não encontrada | ConvitePlus",
  description:
    "Não encontramos essa página, mas você ainda pode descobrir eventos especiais na ConvitePlus.",
};

function Sparkle({
  className,
  delay,
}: {
  className: string;
  delay: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      style={{ animationDelay: delay }}
      viewBox="0 0 32 32"
    >
      <path
        d="M16 2.5c1.4 7.4 5.1 11.1 13.5 13.5-8.4 2.4-12.1 6.1-13.5 13.5C14.6 22.1 10.9 18.4 2.5 16 10.9 13.6 14.6 9.9 16 2.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function PartyIllustration() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto flex aspect-square w-full max-w-[19rem] items-center justify-center sm:max-w-[22rem]"
    >
      <div className="absolute inset-[8%] rounded-full border border-dashed border-primary/20" />
      <div className="absolute inset-[18%] rounded-full bg-primary/5" />

      <Sparkle className="animate-pulse absolute top-[13%] left-[20%] size-7 text-amber-400" delay="0ms" />
      <Sparkle className="animate-pulse absolute top-[27%] right-[12%] size-5 text-primary/70" delay="500ms" />
      <Sparkle className="animate-pulse absolute right-[19%] bottom-[13%] size-6 text-rose-400" delay="1000ms" />
      <Sparkle className="animate-pulse absolute bottom-[21%] left-[12%] size-4 text-amber-400" delay="1500ms" />

      <div className="relative flex size-[52%] rotate-[-6deg] items-center justify-center rounded-[2rem] border border-white/80 bg-white shadow-2xl shadow-primary/10 ring-1 ring-border/60">
        <div className="absolute inset-2 rounded-[1.5rem] border border-dashed border-primary/20" />
        <div className="flex flex-col items-center text-primary">
          <svg
            className="size-16 sm:size-[4.5rem]"
            fill="none"
            viewBox="0 0 72 72"
          >
            <path
              d="M36 63s22-16.5 22-36a22 22 0 1 0-44 0c0 19.5 22 36 22 36Z"
              fill="currentColor"
              opacity=".12"
            />
            <path
              d="M36 63s22-16.5 22-36a22 22 0 1 0-44 0c0 19.5 22 36 22 36Z"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <circle
              cx="36"
              cy="27"
              r="9"
              stroke="currentColor"
              strokeWidth="2.5"
            />
            <path
              d="m32.5 27 2.3 2.3 4.8-5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.5"
            />
          </svg>
          <span className="mt-1 font-heading text-xs font-semibold tracking-[0.18em] uppercase">
            ConvitePlus
          </span>
        </div>
      </div>

      <span className="absolute top-[21%] right-[21%] size-3 rotate-12 rounded-sm bg-amber-300" />
      <span className="absolute bottom-[24%] left-[24%] size-2.5 -rotate-12 rounded-full bg-rose-300" />
      <span className="absolute top-[47%] left-[8%] size-2 rotate-45 rounded-sm bg-primary/40" />
    </div>
  );
}

export default function NotFound() {
  return (
    <main className="relative isolate flex min-h-[calc(100vh-1rem)] flex-1 items-center overflow-hidden bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background px-4 py-10 sm:px-6 lg:px-8">
      <div className="pointer-events-none absolute -top-32 -right-32 -z-10 size-96 rounded-full bg-primary/5 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-32 -z-10 size-[30rem] rounded-full bg-rose-200/20 blur-3xl" />

      <div className="mx-auto w-full max-w-6xl">
        <header className="mb-8 flex justify-center sm:mb-12">
          <Link
            aria-label="ConvitePlus, voltar para a página inicial"
            className="flex items-center gap-3 rounded-full border border-border/70 bg-background/80 px-4 py-2 shadow-sm backdrop-blur transition hover:border-primary/30 hover:bg-background"
            href="/"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground shadow-sm shadow-primary/20">
              C+
            </span>
            <span className="font-heading text-base font-semibold tracking-tight">
              ConvitePlus
            </span>
          </Link>
        </header>

        <Card className="mx-auto grid max-w-5xl items-center gap-2 overflow-hidden border-border/70 bg-card/80 p-6 shadow-xl shadow-primary/5 backdrop-blur sm:grid-cols-[1fr_0.9fr] sm:gap-0 sm:p-10 lg:p-14">
          <section className="order-2 py-4 text-center sm:order-1 sm:py-8 sm:text-left">
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/5 px-3 py-1.5 text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              <span className="size-1.5 rounded-full bg-primary" />
              Página não encontrada
            </p>

            <p
              aria-hidden="true"
              className="font-heading text-7xl leading-none font-bold tracking-[-0.08em] text-primary/10 sm:text-8xl lg:text-9xl"
            >
              404
            </p>

            <h1 className="mt-2 font-heading text-3xl leading-tight font-semibold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              Parece que este convite se perdeu.
            </h1>
            <p className="mx-auto mt-4 max-w-md text-base leading-7 text-muted-foreground sm:mx-0">
              O endereço pode estar incorreto ou a página não existe mais. Que
              tal voltar e encontrar seu próximo momento especial?
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row sm:justify-start">
              <Link
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 transition hover:-translate-y-0.5 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                href="/"
              >
                <svg
                  aria-hidden="true"
                  className="size-4"
                  fill="none"
                  viewBox="0 0 20 20"
                >
                  <path
                    d="m8 4-6 6 6 6M2 10h10a6 6 0 0 1 6 6"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.7"
                  />
                </svg>
                Voltar para o início
              </Link>
              <Link
                className="inline-flex h-11 items-center justify-center rounded-xl border border-border bg-background px-5 text-sm font-semibold text-foreground transition hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                href="/#events-heading"
              >
                Explorar eventos
              </Link>
            </div>
          </section>

          <div className="order-1 mx-auto w-full max-w-sm sm:order-2">
            <PartyIllustration />
          </div>
        </Card>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Um bom evento sempre encontra o caminho de volta.
        </p>
      </div>
    </main>
  );
}
