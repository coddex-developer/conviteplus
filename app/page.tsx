"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatEventDate } from "@/lib/date-format";
import { toast } from "sonner";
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
  confirmedPeople: number;
};

function EventCardSkeleton() {
  return (
    <Card aria-hidden="true" className="gap-0 p-0">
      <Skeleton className="aspect-[1.55] w-full rounded-none" />
      <CardContent className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="space-y-2">
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-16 rounded-xl" />
          <Skeleton className="h-16 rounded-xl" />
        </div>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </CardContent>
      <CardFooter className="border-t px-5 py-4 sm:px-6">
        <Skeleton className="h-4 w-28" />
      </CardFooter>
    </Card>
  );
}

function CalendarIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="M8 3v3m8-3v3M4.5 9.5h15M6 5.5h12a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 18 20.5H6A1.5 1.5 0 0 1 4.5 19V7A1.5 1.5 0 0 1 6 5.5Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M12 7.5v5l3 1.75"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg
      aria-hidden="true"
      className="mt-0.5 size-4 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="M19 10.25c0 5-7 10.25-7 10.25S5 15.25 5 10.25a7 7 0 1 1 14 0Z"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
      <circle cx="12" cy="10" r="2.25" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg
      aria-hidden="true"
      className="size-4 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="M16 19.5v-1.25a3.25 3.25 0 0 0-3.25-3.25h-5.5A3.25 3.25 0 0 0 4 18.25v1.25m15.5 0v-1.25a3.25 3.25 0 0 0-2.25-3.1M9.75 11.5a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Zm7-1a3.25 3.25 0 0 0 0-6.45"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export default function Home() {
  const [events, setEvents] = useState<EventProps[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function getEvents() {
      try {
        const response = await fetch("/api/event");

        if (!response.ok) {
          throw new Error("Não foi possível buscar os eventos.");
        }

        const data: EventProps[] = await response.json();
        setEvents(data);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Erro desconhecido ao carregar os eventos.";
        toast.error("Não foi possível carregar os eventos", {
          description: message,
        });
        setError(
          message,
        );
      } finally {
        setLoading(false);
      }
    }

    getEvents();
  }, []);

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background">
      <div className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <header className="flex items-center justify-between border-b border-border/70 pb-5">
          <Link
            aria-label="ConvitePlus, página inicial"
            className="flex items-center gap-3"
            href="/"
          >
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground shadow-sm shadow-primary/20">
              C+
            </span>
            <span className="font-heading text-lg font-semibold tracking-tight">
              ConvitePlus
            </span>
          </Link>
          <span className="rounded-full border border-border/80 bg-background/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm sm:text-sm">
            Encontre seu próximo evento
          </span>
        </header>

        <section
          aria-labelledby="events-heading"
          className="pt-12 sm:pt-16 lg:pt-20"
        >
          <div className="mb-9 flex flex-col gap-5 sm:mb-11 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <p className="mb-3 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
                Momentos especiais começam aqui
              </p>
              <h1
                className="font-heading text-4xl leading-tight font-semibold tracking-tight text-foreground sm:text-5xl"
                id="events-heading"
              >
                Celebre cada{" "}
                <span className="text-primary">momento.</span>
              </h1>
              <p className="mt-4 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
                Descubra eventos feitos para reunir pessoas e criar boas
                memórias.
              </p>
            </div>

            {!loading && !error && (
              <div className="inline-flex w-fit items-center gap-2 rounded-full border border-border/80 bg-card px-4 py-2 text-sm text-muted-foreground shadow-sm">
                <span className="size-2 rounded-full bg-emerald-500" />
                <span>
                  <strong className="font-semibold text-foreground">
                    {events.length}
                  </strong>{" "}
                  {events.length === 1 ? "evento disponível" : "eventos disponíveis"}
                </span>
              </div>
            )}
          </div>

          {loading ? (
            <div
              aria-label="Carregando eventos"
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3"
              role="status"
            >
              {Array.from({ length: 6 }, (_, index) => (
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
                <CalendarIcon />
              </span>
              <h2 className="font-heading text-lg font-semibold">
                Nenhum evento por aqui ainda
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                Quando novos eventos forem publicados, eles aparecerão nesta
                página.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
              {events.map((event) => (
                <Link
                  className="group/card block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                  href={`/event/${event._id}`}
                  key={event._id}
                >
                <Card
                  className="h-full gap-0 p-0 transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/5"
                >
                  <div className="relative aspect-[1.55] overflow-hidden bg-muted">
                    <Image
                      alt={event.eventName}
                      className="object-cover transition duration-500 group-hover/card:scale-105"
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                      src={event.image}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/10" />
                    <span className="absolute top-4 left-4 rounded-full border border-white/30 bg-black/25 px-3 py-1 text-xs font-medium text-white shadow-sm backdrop-blur-md">
                      Evento
                    </span>
                  </div>

                  <CardContent className="flex flex-1 flex-col gap-5 p-5 sm:p-6">
                    <CardHeader className="gap-1 p-0">
                      <h2 className="font-heading text-xl leading-snug font-semibold tracking-tight text-foreground">
                        {event.eventName}
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        {event.city}, {event.state}
                      </p>
                    </CardHeader>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-muted/70 p-3">
                        <div className="mb-2 flex items-center gap-2 text-primary">
                          <CalendarIcon />
                          <span className="text-[11px] font-semibold tracking-wide uppercase">
                            Data
                          </span>
                        </div>
                        <p className="truncate text-sm font-medium text-foreground">
                          {formatEventDate(event.dateOfEvent)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-muted/70 p-3">
                        <div className="mb-2 flex items-center gap-2 text-primary">
                          <ClockIcon />
                          <span className="text-[11px] font-semibold tracking-wide uppercase">
                            Horário
                          </span>
                        </div>
                        <p className="truncate text-sm font-medium text-foreground">
                          {event.timeOfEvent}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 text-sm leading-5 text-muted-foreground">
                      <PinIcon />
                      <p className="line-clamp-2">
                        {event.addressOfEvent}
                        <span className="text-muted-foreground/80">
                          {" "}
                          · {event.city}, {event.state}
                        </span>
                      </p>
                    </div>
                  </CardContent>

                  <CardFooter className="gap-2 border-t border-border/70 px-5 py-4 text-sm text-muted-foreground sm:px-6">
                    <UsersIcon />
                    <span>
                      {event.confirmedPeople}{" "}
                      {event.confirmedPeople === 1
                        ? "convidado confirmado"
                        : "convidados confirmados"}
                    </span>
                  </CardFooter>
                </Card>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
