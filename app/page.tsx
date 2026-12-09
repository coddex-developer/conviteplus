import { BrandLogo } from "@/components/brand-logo";
import type { Metadata } from "next";
import { publicSiteOrigin, homeTitle, homeDescription } from "@/lib/public-site-seo";
import { HomeAnalytics } from "@/components/home-analytics";
import Link from "next/link";
import {
  ArrowRight,
  Baby,
  Cake,
  CalendarDays,
  Gift,
  GraduationCap,
  House,
  PartyPopper,
  Users,
  Heart,
  ShieldCheck,
} from "lucide-react";
import { PublicSiteHeader } from "@/components/public-site-header";
import { buttonVariants } from "@/components/ui/button";

const origin = publicSiteOrigin();
export const metadata: Metadata = {
  title: homeTitle, description: homeDescription,
  ...(origin ? { metadataBase: new URL(origin), alternates: { canonical: "/" } } : {}),
  openGraph: { title: homeTitle, description: homeDescription, type: "website", locale: "pt_BR", siteName: "ConvitePlus", ...(origin ? { url: origin, images: [{ url: origin + "/images/logo.png", alt: "ConvitePlus" }] } : {}) },
  twitter: { card: "summary", title: homeTitle, description: homeDescription },
  robots: { index: true, follow: true },
};

const occasions = [
  { icon: Heart, title: "Casamentos", description: "Cerimônias e celebrações a dois." },
  { icon: Cake, title: "Aniversários", description: "Festas infantis, de adultos e de 15 anos." },
  { icon: Baby, title: "Chás de bebê", description: "Celebre a chegada de uma nova vida." },
  { icon: Gift, title: "Chás revelação", description: "Compartilhe a emoção da surpresa." },
  { icon: House, title: "Casa nova", description: "Chás de casa nova e de panela, com convites de encontros." },
  { icon: GraduationCap, title: "Formaturas", description: "Comemore suas grandes conquistas." },
  { icon: Users, title: "Confraternizações", description: "Reúna amigos, familiares ou colegas." },
  { icon: PartyPopper, title: "Outras celebrações", description: "Personalize seu convite para cada ocasião." },
];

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
        <div aria-hidden="true" className="decorative-background decorative-background-home" />

        <div className="mx-auto grid w-full max-w-7xl items-center gap-14 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-24">
          <div className="cp-enter max-w-2xl">
            <h1 className="mt-6 font-heading text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Convites digitais
              <span className="block text-app-brand">
                para momentos especiais.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-app-ink-muted sm:text-lg sm:leading-8">
              Crie convites digitais personalizados para seus momentos especiais.
              Compartilhe por link e acompanhe confirmações de presença e presentes em um só lugar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link className={buttonVariants({ size: "lg" })} href="/entrar" data-home-cta="create">
                Criar meu convite gratuito
                <ArrowRight className="size-4" />
              </Link>
              <Link className={buttonVariants({ size: "lg", variant: "outline" })} href="/convidado/entrar">Recebi um convite</Link>
            </div>
            <p className="mt-4 text-sm leading-6 text-app-ink-muted">
              Crie, edite e visualize gratuitamente. A publicação utiliza créditos ou o benefício da assinatura.
            </p>
          </div>

          <section aria-labelledby="occasions-heading" className="cp-enter cp-enter-delay-2 min-w-0 lg:border-l lg:border-app-line lg:pl-10">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-app-brand">
              Para cada momento especial
            </p>
            <h2 id="occasions-heading" className="mt-2 font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
              Uma solução para suas celebrações
            </h2>
            <p className="mt-3 text-sm leading-6 text-app-ink-muted">
              Escolha uma ocasião e personalize seu convite no Studio.
            </p>
            <ul className="mt-6 grid gap-x-6 sm:grid-cols-2">
              {occasions.map(({ icon: Icon, title, description }) => (
                <li key={title} className="flex min-w-0 items-start gap-3 border-b border-app-line py-4">
                  <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-app-brand" />
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-app-ink">{title}</h3>
                    <p className="mt-1 text-xs leading-5 text-app-ink-muted">{description}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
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
              Organize sua celebração, compartilhe o convite e acompanhe as respostas dos convidados sem complicação.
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
              href="/entrar" data-home-cta="create"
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
            <BrandLogo alt="logo-icon" width={720} height={720} className="w-20 rounded bg-transparent"/>
          </Link>
          <p className="text-sm text-app-ink-muted">
            Mais perto de quem faz cada momento valer a pena.
          </p>
        </div>
      </footer>
      <HomeAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
    </main>
  );
}

