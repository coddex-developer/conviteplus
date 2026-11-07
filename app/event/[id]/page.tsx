"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { PublicNavbar } from "@/components/public-navbar";

type PublicEvent = {
  _id: string;
  image: string;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  allowOpenList: boolean;
  rsvpDeadline?: string | null;
  deadlinePassed: boolean;
  participationStatus: "pending" | "approved" | "rejected" | null;
};

function EventContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [participationStatus, setParticipationStatus] = useState<
    PublicEvent["participationStatus"]
  >(null);
  const [cancellingRequest, setCancellingRequest] = useState(false);

  const loadEvent = useCallback(async () => {
    const response = await fetch(`/api/event/${id}`, { cache: "no-store" });
    const data = (await response.json()) as PublicEvent | { message?: string };
    if (!response.ok || !("_id" in data)) {
      throw new Error(
        !("_id" in data) && data.message
          ? data.message
          : "Não foi possível carregar o evento.",
      );
    }
    setEvent(data);
    setParticipationStatus(data.participationStatus);
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      Promise.all([
        loadEvent(),
        fetch("/api/guest/auth/session", {
          cache: "no-store",
          signal: controller.signal,
        }).then(async (response) => {
          if (!response.ok) return null;
          return (await response.json()) as { name?: string };
        }),
      ])
        .then(([, session]) => {
          if (controller.signal.aborted) return;
          setAuthenticated(session !== null);
          if (session?.name) setName(session.name);
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          toast.error("Não foi possível carregar o evento", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadEvent]);

  async function requestParticipation(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!authenticated) {
      router.push(`/guest/login?next=${encodeURIComponent(`/evento/${id}`)}`);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`/api/guest/events/${id}/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await response.json()) as {
        message?: string;
      };
      if (!response.ok) {
        if (response.status === 409) await loadEvent();
        throw new Error(data.message ?? "Não foi possível solicitar participação.");
      }
      setParticipationStatus("pending");
      toast.success("Pedido enviado", { description: data.message });
    } catch (error) {
      toast.error("Não foi possível solicitar participação", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelParticipationRequest() {
    setCancellingRequest(true);
    try {
      const response = await fetch(`/api/guest/events/${id}/request`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível cancelar o pedido.");
      }
      setParticipationStatus(null);
      toast.success("Pedido cancelado", { description: data.message });
    } catch (error) {
      toast.error("Não foi possível cancelar o pedido", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setCancellingRequest(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <p className="text-sm text-muted-foreground" role="status">
          Carregando evento...
        </p>
      </main>
    );
  }

  if (!event) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <section className="rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="font-heading text-2xl font-semibold">Evento não encontrado</h1>
          <Link className="mt-4 inline-flex text-sm font-semibold text-primary" href="/">
            Voltar aos eventos
          </Link>
        </section>
      </main>
    );
  }

  const deadlinePassed = event.deadlinePassed;

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-5xl">
        <PublicNavbar
          className="mb-6 border-b border-border/70 pb-4"
          onLogout={() => {
            setAuthenticated(false);
            setParticipationStatus(null);
          }}
        />

        <article className="overflow-hidden rounded-[1.75rem] border border-border/70 bg-card shadow-xl shadow-primary/5">
          <div className="relative min-h-64 sm:min-h-96">
            <Image
              alt={event.eventName}
              className="object-cover"
              fill
              priority
              sizes="(max-width: 768px) 100vw, 1024px"
              src={event.image}
              unoptimized
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-10">
              <p className="text-xs font-semibold tracking-[0.18em] text-white/75 uppercase">
                {formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}
              </p>
              <h1 className="mt-2 font-heading text-3xl font-semibold sm:text-5xl">
                {event.eventName}
              </h1>
            </div>
          </div>
          <div className="grid gap-8 p-5 sm:p-9 md:grid-cols-[1fr_0.8fr]">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold tracking-wide text-primary uppercase">Local</p>
                <p className="mt-1 text-sm leading-6">
                  {event.addressOfEvent}, {event.city}, {event.state}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                  Data e horário
                </p>
                <p className="mt-1 text-sm">
                  {formatEventDate(event.dateOfEvent)} às {event.timeOfEvent}
                </p>
              </div>
              {event.rsvpDeadline && (
                <div>
                  <p className="text-xs font-semibold tracking-wide text-primary uppercase">
                    Prazo para responder
                  </p>
                  <p className="mt-1 text-sm">{formatDateTime(event.rsvpDeadline)}</p>
                </div>
              )}
            </div>

            <section className="rounded-2xl border border-border/70 bg-muted/30 p-5">
              <h2 className="font-heading text-xl font-semibold">Quer participar?</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Pedidos feitos pelo catálogo precisam ser aprovados pelo organizador.
                Se você recebeu um convite direto, use o link do convite para responder sem
                aguardar aprovação.
              </p>
              {participationStatus === "approved" ? (
                <div className="mt-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm leading-6 text-emerald-900">
                  <p className="font-semibold">
                    Você já participa deste evento.
                  </p>
                  <p className="mt-1">
                    Sua participação está registrada. Você pode acompanhar seus
                    eventos pela área do convidado.
                  </p>
                  <Link
                    className="mt-3 inline-flex font-semibold text-emerald-900 underline underline-offset-4"
                    href="/guest/dashboard"
                  >
                    Acessar minha área
                  </Link>
                </div>
              ) : participationStatus === "pending" ? (
                <div className="mt-4 space-y-3 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm leading-6 text-amber-900">
                  <p>
                    Seu pedido para participar deste evento já foi enviado e
                    está aguardando a resposta do organizador. Você pode
                    acompanhar o status na área do convidado.
                  </p>
                  <Button
                    disabled={cancellingRequest}
                    onClick={() => void cancelParticipationRequest()}
                    variant="outline"
                  >
                    {cancellingRequest ? "Cancelando..." : "Cancelar solicitação"}
                  </Button>
                </div>
              ) : !event.allowOpenList || deadlinePassed ? (
                <p className="mt-4 rounded-xl bg-muted p-3 text-sm text-muted-foreground">
                  {deadlinePassed
                    ? "O prazo de confirmação deste evento terminou."
                    : "O organizador encerrou os pedidos pelo catálogo."}
                </p>
              ) : authenticated ? (
                <form className="mt-4 space-y-3" onSubmit={requestParticipation}>
                  <label className="block space-y-2 text-sm font-medium">
                    Seu nome
                    <input
                      autoComplete="name"
                      className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                      onChange={(inputEvent) => setName(inputEvent.target.value)}
                      required
                      value={name}
                    />
                  </label>
                  <Button className="w-full" disabled={submitting} type="submit">
                    {submitting ? "Enviando..." : "Solicitar participação"}
                  </Button>
                </form>
              ) : (
                <Button
                  className="mt-4 w-full"
                  onClick={() =>
                    router.push(`/guest/login?next=${encodeURIComponent(`/evento/${id}`)}`)
                  }
                >
                  Entrar com meu telefone
                </Button>
              )}
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}

export default function PublicEventPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-4">
          <p className="text-sm text-muted-foreground">Carregando...</p>
        </main>
      }
    >
      <EventContent />
    </Suspense>
  );
}
