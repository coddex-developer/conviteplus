import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Heart,
  ShieldCheck,
} from "lucide-react";
import { PublicSiteHeader } from "@/components/public-site-header";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { INVITATION_TEMPLATE_CATALOG } from "@/lib/invitation-design";

const occasionLabels: Record<string, string> = {
  casamento: "Casamento",
  aniversario: "Aniversário",
  "festa-infantil": "Festa infantil",
};

// Modelos demonstrativos do catálogo: a home nunca exibe eventos reais de clientes.
const showcase = INVITATION_TEMPLATE_CATALOG.slice(0, 6);
const benefits = [
  {
    icon: CalendarDays,
    title: "Tudo em um só lugar",
    description:
      "Crie o convite, compartilhe o link e acompanhe cada resposta e presente.",
  },
  {
    icon: Heart,
    title: "Mais tempo para celebrar",
    description:
      "Uma experiência simples para você cuidar da resposta e aproveitar o momento.",
  },
  {
    icon: ShieldCheck,
    title: "Compartilhamento privado",
    description:
      "Seu convite só é acessado por quem recebe o link; nada é divulgado em vitrines públicas.",
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-app-canvas text-app-ink">
      <PublicSiteHeader showSectionLinks />

      <section className="relative isolate overflow-hidden border-b border-app-line">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10"
        >
          <div className="absolute -top-44 right-[-12%] size-[34rem] rounded-full bg-app-brand-soft/80 blur-3xl" />
          <div className="absolute bottom-[-16rem] left-[-10rem] size-[28rem] rounded-full bg-app-accent-soft/70 blur-3xl" />
        </div>

        <div className="mx-auto grid w-full max-w-7xl items-center gap-14 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-24">
          <div className="cp-enter max-w-2xl">
            <h1 className="mt-6 font-heading text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Bons momentos
              <span className="block text-app-brand">
                merecem ser vividos.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-app-ink-muted sm:text-lg sm:leading-8">
              Crie convites bonitos, compartilhe por link e acompanhe cada
              resposta, presente e confirmação em um só lugar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link className={buttonVariants({ size: "lg" })} href="/entrar">
                Criar meu convite gratuito
                <ArrowRight className="size-4" />
              </Link>
              <a className={buttonVariants({ size: "lg", variant: "outline" })} href="#models">
                Ver modelos
              </a>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-app-lg border border-app-line bg-app-surface/80 p-4">
                <dt className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-app-ink-muted uppercase">
                  <ShieldCheck className="size-4 text-app-success" />
                  Simples de acompanhar
                </dt>
                <dd className="mt-1.5 text-sm leading-6 text-app-ink">
                  Confirmação e atualizações em um só lugar.
                </dd>
              </div>
              <div className="rounded-app-lg border border-app-line bg-app-surface/80 p-4">
                <dt className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-app-ink-muted uppercase">
                  <Heart className="size-4 text-app-accent" />
                  Feito para celebrar
                </dt>
                <dd className="mt-1.5 text-sm leading-6 text-app-ink">
                  Uma experiência acolhedora do convite ao evento.
                </dd>
              </div>
            </dl>
          </div>

          <div aria-hidden="true" className="cp-enter cp-enter-delay-2 relative mx-auto w-full max-w-md">
            <div className="absolute -inset-5 -z-10 rounded-app-2xl bg-app-brand/10 blur-2xl" />
            <div className="rotate-[-2.5deg] rounded-app-2xl border border-app-line bg-app-surface p-7 shadow-app-lg">
              <div className="flex items-center justify-between text-[11px] font-semibold tracking-[0.22em] text-app-ink-muted uppercase">
                <span>Você está convidado</span>
                <span className="size-2 rounded-full bg-app-accent" />
              </div>
              <div className="mt-8 space-y-2">
                <p className="font-heading text-3xl leading-tight font-semibold tracking-tight text-balance">
                  Uma noite para lembrar
                </p>
                <p className="text-sm leading-6 text-app-ink-muted">
                  Encontros que merecem ser celebrados com quem importa.
                </p>
              </div>
              <div className="mt-8 grid grid-cols-2 gap-3 border-t border-app-line pt-5 text-sm">
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-app-ink-muted uppercase">
                    Data
                  </p>
                  <p className="mt-1 font-medium">Sábado, 20h</p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-app-ink-muted uppercase">
                    Local
                  </p>
                  <p className="mt-1 font-medium">Salão principal</p>
                </div>
              </div>
            </div>
            <div className="absolute -right-3 -bottom-6 rotate-[4deg] rounded-app-lg border border-app-line bg-app-surface px-4 py-3 shadow-app-md">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-app-ink-muted uppercase">
                Confirmação
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 font-heading text-sm font-semibold text-app-success-ink">
                <span className="size-1.5 rounded-full bg-app-success" />
                Presença confirmada
              </p>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="models-heading"
        className="scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        id="models"
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col gap-5 border-b border-app-line pb-8 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-app-brand uppercase">
                Modelos
              </p>
              <h2
                className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl"
                id="models-heading"
              >
                Escolha um modelo e personalize
              </h2>
              <p className="mt-2 text-base leading-7 text-app-ink-muted">
                Exemplos ilustrativos. Criar, editar e visualizar é gratuito; você só paga ao publicar.
              </p>
            </div>
            <Link className={buttonVariants({ size: "lg" })} href="/entrar">
              Criar meu convite gratuito
              <ArrowRight className="size-4" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {showcase.map((template) => (
              <article className="group/card rounded-app-xl" key={template.id}>
                <Card className="h-full gap-0 p-0 transition duration-300 hover:-translate-y-1 hover:shadow-app-md">
                  <div className="relative aspect-[1.55] overflow-hidden bg-app-surface-muted">
                    <Image
                      alt={`Modelo ${template.label}`}
                      className="object-cover transition duration-500 group-hover/card:scale-[1.04]"
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      src={template.photo}
                      unoptimized
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-app-ink/55 via-transparent to-transparent" />
                    <span className="absolute top-4 left-4 inline-flex items-center rounded-full bg-app-surface/90 px-2.5 py-0.5 text-[11px] font-semibold text-app-ink shadow-app-xs backdrop-blur">
                      {occasionLabels[template.occasion] ?? "Celebração"}
                    </span>
                  </div>
                  <div className="p-5 sm:p-6">
                    <h3 className="font-heading text-xl leading-snug font-semibold tracking-tight">
                      {template.label}
                    </h3>
                  </div>
                </Card>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="benefits-heading"
        className="scroll-mt-24 border-y border-app-line bg-app-surface/60 px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        id="benefits"
      >
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-app-brand uppercase">
              Uma experiência pensada para você
            </p>
            <h2
              className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl"
              id="benefits-heading"
            >
              Mais simples, do convite à celebração
            </h2>
            <p className="mt-2 text-base leading-7 text-app-ink-muted">
              O essencial para encontrar eventos e cuidar das suas respostas sem
              complicação.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {benefits.map(({ icon: Icon, title, description }) => (
              <article
                className="rounded-app-xl border border-app-line bg-app-surface p-6 shadow-app-xs sm:p-7"
                key={title}
              >
                <span className="flex size-11 items-center justify-center rounded-app-lg bg-app-brand-soft text-app-brand-ink">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-5 font-heading text-lg font-semibold tracking-tight">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-app-ink-muted">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="about-heading"
        className="scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        id="about"
      >
        <div className="mx-auto max-w-6xl overflow-hidden rounded-app-2xl bg-app-brand px-6 py-12 text-app-brand-fg shadow-app-md sm:px-12 sm:py-16">
          <div className="max-w-3xl">
            <span className="flex size-11 items-center justify-center rounded-app-lg bg-app-brand-fg/10">
              <Heart className="size-5" />
            </span>
            <h2
              className="mt-6 font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl"
              id="about-heading"
            >
              Bons encontros começam com um convite.
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-7 text-app-brand-fg/75">
              Escolha um modelo, personalize cada detalhe e compartilhe o
              link com quem você quer ver na celebração.
            </p>
            <Link
              className="mt-8 inline-flex h-11 items-center justify-center gap-2 rounded-app-md bg-app-brand-fg px-5 text-sm font-semibold text-app-brand transition hover:bg-app-brand-fg/90"
              href="/entrar"
            >
              Criar meu convite gratuito
              <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-app-line bg-app-surface/70 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <Link
            aria-label="ConvitePlus, voltar ao início"
            className="flex items-center gap-2.5"
            href="/"
          >
            <Image alt="logo-icon" width={720} height={720} className="w-20 rounded bg-transparent" src={'/images/logo.png'}/>
          </Link>
          <p className="text-sm text-app-ink-muted">
            Mais perto de quem faz cada momento valer a pena.
          </p>
        </div>
      </footer>
    </main>
  );
}

