"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Clock3,
  Heart,
  MapPin,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { formatEventDate } from "@/lib/date-format";
import { toast } from "sonner";
import { PublicNavbar } from "@/components/public-navbar";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

type EventProps = {
  _id: string;
  image: string;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
};

const benefits = [
  {
    icon: CalendarDays,
    title: "Tudo em um só lugar",
    description:
      "Encontre os detalhes do evento e acompanhe suas participações com facilidade.",
  },
  {
    icon: Heart,
    title: "Mais tempo para celebrar",
    description:
      "Uma experiência simples para você cuidar da resposta e aproveitar o momento.",
  },
  {
    icon: ShieldCheck,
    title: "Acompanhamento tranquilo",
    description:
      "Consulte seus pedidos e atualizações diretamente na sua área de convidado.",
  },
];

function EventCardSkeleton() {
  return (
    <Card aria-hidden="true" className="gap-0 overflow-hidden p-0">
      <Skeleton className="aspect-[1.55] w-full rounded-none" />
      <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="space-y-2">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <div className="flex gap-3">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-4 w-20" />
        </div>
        <Skeleton className="h-4 w-full" />
      </CardContent>
    </Card>
  );
}

export default function Home() {
  const [events, setEvents] = useState<EventProps[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function getEvents() {
      try {
        const response = await fetch("/api/event", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = (await response.json()) as
          | EventProps[]
          | { message?: string };
        if (!response.ok || !Array.isArray(data)) {
          throw new Error(
            !Array.isArray(data) && data.message
              ? data.message
              : "Não foi possível buscar os eventos.",
          );
        }
        setEvents(data);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        const message =
          loadError instanceof Error
            ? loadError.message
            : "Erro desconhecido ao carregar os eventos.";
        toast.error("Não foi possível carregar os eventos", {
          description: message,
        });
        setError(message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void getEvents();
    return () => controller.abort();
  }, []);

  return (
    <main className="min-h-screen bg-background">
      <div className="sticky top-0 z-50 border-b border-border/70 bg-background/90 shadow-sm shadow-primary/[0.03] backdrop-blur-xl">
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
          <PublicNavbar className="min-h-[72px]" tagline="Celebre bons momentos" />
          <nav
            aria-label="Navegação da página"
            className="flex items-center justify-center gap-6 border-t border-border/50 py-2 text-xs font-medium text-muted-foreground sm:justify-end sm:gap-8"
          >
            <a className="transition hover:text-primary" href="#events">
              Eventos
            </a>
            <a className="transition hover:text-primary" href="#benefits">
              Benefícios
            </a>
            <a className="transition hover:text-primary" href="#about">
              Sobre
            </a>
          </nav>
        </div>
      </div>

      <section className="relative isolate overflow-hidden border-b border-border/60 bg-[radial-gradient(ellipse_at_75%_5%,_var(--tw-gradient-stops))] from-rose-100/80 via-background to-background">
        <div
          aria-hidden="true"
          className="absolute -top-32 -right-24 -z-10 size-96 rounded-full bg-primary/10 blur-3xl"
        />
        <div className="mx-auto grid min-h-[560px] w-full max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-primary/15 bg-card/80 px-3.5 py-2 text-xs font-semibold tracking-wide text-primary shadow-sm">
              <Sparkles className="size-4" />
              Momentos especiais começam aqui
            </p>
            <h1 className="mt-6 font-heading text-5xl leading-[1.08] font-semibold tracking-tight text-foreground sm:text-6xl lg:text-7xl">
              Bons momentos
              <span className="block text-primary">merecem ser vividos.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
              Descubra celebrações, encontre os detalhes que precisa e
              acompanhe seus convites de um jeito simples e acolhedor.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/20 transition hover:-translate-y-0.5 hover:opacity-95"
                href="#events"
              >
                Explorar eventos
                <ArrowDown className="size-4" />
              </a>
              <Link
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border bg-card/80 px-6 text-sm font-semibold transition hover:border-primary/30 hover:bg-card"
                href="/guest/dashboard"
              >
                Acessar minha área
                <ArrowRight className="size-4" />
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-700">
                  <ShieldCheck className="size-4" />
                </span>
                Simples de acompanhar
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Heart className="size-4" />
                </span>
                Feito para celebrar
              </span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-xl lg:ml-auto">
            <div
              aria-hidden="true"
              className="absolute -inset-5 rounded-[2.5rem] bg-gradient-to-br from-primary/15 via-rose-200/20 to-amber-100/50 blur-2xl"
            />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/70 bg-card p-3 shadow-2xl shadow-primary/10 sm:p-4">
              <div className="relative aspect-[1.12] overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-rose-100 via-amber-50 to-primary/10">
                {events[0]?.image ? (
                  <Image
                    alt=""
                    className="object-cover"
                    fill
                    priority
                    sizes="(max-width: 1024px) 90vw, 45vw"
                    src={events[0].image}
                    unoptimized
                  />
                ) : (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <div className="absolute size-64 rounded-full border border-primary/10 bg-white/40" />
                    <div className="absolute size-44 rounded-full border border-primary/15 bg-white/40" />
                    <div className="relative flex size-24 items-center justify-center rounded-[2rem] bg-white/80 text-primary shadow-xl shadow-primary/10">
                      <Sparkles className="size-10" />
                    </div>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/5" />
                <div className="absolute top-5 left-5 inline-flex items-center gap-2 rounded-full border border-white/30 bg-black/20 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                  <span className="size-2 rounded-full bg-emerald-300" />
                  Momentos para compartilhar
                </div>
                <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-8">
                  <p className="text-xs font-semibold tracking-[0.18em] text-white/80 uppercase">
                    Encontre seu próximo encontro
                  </p>
                  <p className="mt-2 font-heading text-2xl font-semibold sm:text-3xl">
                    Cada convite abre espaço para uma boa história.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 p-2 pt-4 sm:gap-4 sm:p-3 sm:pt-5">
                <div className="rounded-2xl bg-muted/70 p-4">
                  <CalendarDays className="size-5 text-primary" />
                  <p className="mt-3 text-sm font-semibold">Descubra</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Veja os detalhes dos eventos publicados.
                  </p>
                </div>
                <div className="rounded-2xl bg-muted/70 p-4">
                  <Heart className="size-5 text-primary" />
                  <p className="mt-3 text-sm font-semibold">Acompanhe</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Tenha seus convites sempre à mão.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="events-heading"
        className="scroll-mt-32 px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        id="events"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mb-9 max-w-2xl sm:mb-12">
            <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              Um convite para viver algo especial
            </p>
            <h2
              className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl"
              id="events-heading"
            >
              Eventos para você descobrir
            </h2>
            <p className="mt-3 text-base leading-7 text-muted-foreground">
              Explore os detalhes e encontre a celebração que combina com você.
            </p>
          </div>

          {loading ? (
            <div
              aria-label="Carregando eventos"
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3"
              role="status"
            >
              {Array.from({ length: 3 }, (_, index) => (
                <EventCardSkeleton key={index} />
              ))}
              <span className="sr-only">Carregando eventos...</span>
            </div>
          ) : error ? (
            <Card className="items-center border-destructive/20 bg-destructive/5 px-6 py-12 text-center">
              <p className="font-heading text-lg font-semibold">
                Não foi possível carregar os eventos
              </p>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                {error} Verifique sua conexão e tente novamente em instantes.
              </p>
            </Card>
          ) : events.length === 0 ? (
            <Card className="items-center border-dashed px-6 py-14 text-center">
              <span className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <CalendarDays className="size-5" />
              </span>
              <h3 className="font-heading text-lg font-semibold">
                Novas celebrações estão a caminho
              </h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                Quando novos eventos forem publicados, você poderá encontrá-los
                aqui.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {events.map((event) => (
                <Link
                  className="group/card block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                  href={`/evento/${event._id}`}
                  key={event._id}
                >
                  <Card className="h-full gap-0 overflow-hidden p-0 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/5">
                    <div className="relative aspect-[1.55] overflow-hidden bg-muted">
                      <Image
                        alt={event.eventName}
                        className="object-cover transition duration-500 group-hover/card:scale-105"
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        src={event.image}
                        unoptimized
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10" />
                      <span className="absolute top-4 left-4 rounded-full border border-white/30 bg-black/25 px-3 py-1 text-xs font-medium text-white shadow-sm backdrop-blur-md">
                        Celebração
                      </span>
                    </div>

                    <CardContent className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
                      <CardHeader className="gap-1 p-0">
                        <h3 className="font-heading text-xl leading-snug font-semibold tracking-tight text-foreground">
                          {event.eventName}
                        </h3>
                        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <MapPin className="size-4 shrink-0 text-primary" />
                          {event.city}, {event.state}
                        </p>
                      </CardHeader>

                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
                        <span className="inline-flex items-center gap-2">
                          <CalendarDays className="size-4 text-primary" />
                          {formatEventDate(event.dateOfEvent)}
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <Clock3 className="size-4 text-primary" />
                          {event.timeOfEvent}
                        </span>
                      </div>

                      <div className="flex items-start gap-2.5 text-sm leading-5 text-muted-foreground">
                        <MapPin className="mt-0.5 size-4 shrink-0 text-primary" />
                        <p className="line-clamp-2">
                          {event.addressOfEvent}
                          <span className="text-muted-foreground/80">
                            {" "}
                            · {event.city}, {event.state}
                          </span>
                        </p>
                      </div>
                    </CardContent>

                    <CardFooter className="justify-between gap-2 border-t border-border/70 px-5 py-4 text-sm sm:px-6">
                      <span className="font-semibold text-primary">
                        Ver detalhes do evento
                      </span>
                      <ArrowRight className="size-4 text-primary transition-transform group-hover/card:translate-x-1" />
                    </CardFooter>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>

      <section
        aria-labelledby="benefits-heading"
        className="scroll-mt-32 border-y border-border/60 bg-muted/35 px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        id="benefits"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-12">
            <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              Uma experiência pensada para você
            </p>
            <h2
              className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl"
              id="benefits-heading"
            >
              Mais simples, do convite à celebração
            </h2>
            <p className="mt-3 text-base leading-7 text-muted-foreground">
              O essencial para encontrar eventos e cuidar das suas respostas
              sem complicação.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {benefits.map(({ icon: Icon, title, description }) => (
              <article
                className="rounded-2xl border border-border/70 bg-card p-6 shadow-sm shadow-primary/[0.02] sm:p-7"
                key={title}
              >
                <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-5 font-heading text-lg font-semibold">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {description}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="about-heading"
        className="scroll-mt-32 px-4 py-16 sm:px-6 sm:py-20 lg:px-8"
        id="about"
      >
        <div className="mx-auto flex max-w-5xl flex-col items-center rounded-[2rem] border border-primary/10 bg-gradient-to-br from-primary/5 via-card to-rose-100/40 px-6 py-10 text-center sm:px-12 sm:py-14">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Heart className="size-5" />
          </span>
          <h2
            className="mt-5 font-heading text-3xl font-semibold tracking-tight sm:text-4xl"
            id="about-heading"
          >
            Bons encontros começam com um convite.
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-7 text-muted-foreground">
            Explore os eventos, consulte cada detalhe e acompanhe suas
            participações com praticidade. O próximo momento especial pode
            estar esperando por você.
          </p>
          <a
            className="mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            href="#events"
          >
            Encontrar um evento
            <ArrowRight className="size-4" />
          </a>
        </div>
      </section>

      <footer className="border-t border-border/70 bg-card/70 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <Link
            aria-label="ConvitePlus, voltar ao início"
            className="flex items-center gap-3"
            href="/"
          >
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground">
              C+
            </span>
            <span className="font-heading text-base font-semibold">
              ConvitePlus
            </span>
          </Link>
          <p className="text-sm text-muted-foreground">
            Mais perto de quem faz cada momento valer a pena.
          </p>
          <Link
            className="text-sm font-semibold text-primary transition hover:underline"
            href="/guest/dashboard"
          >
            Minha área de convidado
          </Link>
        </div>
      </footer>
    </main>
  );
}
