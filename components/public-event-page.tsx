"use client";

import Image from "next/image";
import Link from "next/link";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  CalendarX,
  CircleCheck,
  Clock3,
  LogIn,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { ClosedInvitation } from "@/components/closed-invitation";
import { confirmationDeadlinePassed } from "@/lib/invitation-visibility";
import { PublicSiteHeader } from "@/components/public-site-header";
import { PageSpinner } from "@/components/ui/page-spinner";

type PublicEvent = {
  _id: string;
  image: string;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  allowOpenList: boolean;
  rsvpDeadline?: string | null;
  deadlinePassed: boolean;
  participationStatus: "pending" | "approved" | "rejected" | null;
};

function EventContent({ id, reference }: { id: string; reference: string }) {
  const router = useRouter();
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [now, setNow] = useState(0);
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
    setNow(Date.now());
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

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", tick); };
  }, []);

  async function requestParticipation(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!authenticated) {
      router.push(`/convidado/entrar?next=${encodeURIComponent(`/e/${reference}`)}`);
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
        throw new Error(
          data.message ?? "Não foi possível solicitar participação.",
        );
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
    return <PageSpinner label="Carregando evento" />;
  }

  if (!event) {
    return (
      <main className="app-scope flex min-h-screen items-center justify-center bg-app-canvas px-4 py-10 text-app-ink">
        <section className="w-full max-w-md rounded-[1.75rem] border border-app-line bg-app-surface p-8 text-center shadow-app-sm">
          <span className="mx-auto flex size-12 items-center justify-center rounded-app-xl bg-app-brand-soft text-app-brand-ink">
            <CalendarX className="size-6" />
          </span>
          <h1 className="mt-4 font-heading text-2xl font-semibold tracking-tight">
            Evento não encontrado
          </h1>
          <p className="mt-2 text-sm leading-6 text-app-ink-muted">
            O evento pode ter sido removido ou o link está incorreto.
          </p>
          <Link
            className={buttonVariants({ className: "mt-6 w-full" })}
            href="/"
          >
            Voltar aos eventos
          </Link>
        </section>
      </main>
    );
  }

  const deadlinePassed = event.deadlinePassed || confirmationDeadlinePassed(event.rsvpDeadline, now);
  if (deadlinePassed) return <main className="app-scope min-h-dvh bg-app-canvas text-app-ink"><PublicSiteHeader /><div className="mx-auto max-w-xl px-4 py-10"><ClosedInvitation eventName={event.eventName} /></div></main>;

  return (
    <main className="app-scope min-h-screen bg-app-canvas text-app-ink">
      <PublicSiteHeader
        onLogout={() => {
          setAuthenticated(false);
          setParticipationStatus(null);
        }}
      />

      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-app-ink-muted transition hover:text-app-ink"
          href="/"
        >
          <ArrowLeft className="size-4" />
          Todos os eventos
        </Link>

        <article className="mt-5 overflow-hidden rounded-[1.75rem] border border-app-line bg-app-surface shadow-app-sm">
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
            <div className="absolute inset-0 bg-gradient-to-t from-app-ink/85 via-app-ink/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-10">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold tracking-[0.16em] uppercase backdrop-blur">
                <CalendarDays className="size-3.5" />
                {formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}
              </span>
              <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
                {event.eventName}
              </h1>
            </div>
          </div>

          <div className="grid gap-8 p-5 sm:p-9 md:grid-cols-[1fr_0.85fr]">
            <div className="space-y-6">
              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-app-xl border border-app-line bg-app-surface-muted/50 p-4">
                  <dt className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-app-ink-muted uppercase">
                    <CalendarDays className="size-4 text-app-brand" />
                    Data e horário
                  </dt>
                  <dd className="mt-1.5 text-sm font-medium text-app-ink">
                    {formatEventDate(event.dateOfEvent)} às {event.timeOfEvent}
                  </dd>
                </div>
                {event.rsvpDeadline ? (
                  <div className="rounded-app-xl border border-app-line bg-app-surface-muted/50 p-4">
                    <dt className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.14em] text-app-ink-muted uppercase">
                      <Clock3 className="size-4 text-app-brand" />
                      Prazo para responder
                    </dt>
                    <dd className="mt-1.5 text-sm font-medium text-app-ink">
                      {formatDateTime(event.rsvpDeadline)}
                    </dd>
                  </div>
                ) : null}
              </dl>

              <div className="rounded-app-xl border border-app-line p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-app-ink">
                  <ShieldCheck className="size-4 text-app-success" />
                  Participação acompanhada de perto
                </p>
                <p className="mt-1.5 text-sm leading-6 text-app-ink-muted">
                  Pedidos feitos pelo catálogo passam pela aprovação do
                  organizador. Você pode acompanhar cada atualização na sua área
                  de convidado.
                </p>
              </div>
            </div>

            <section className="rounded-app-xl border border-app-line bg-app-surface-muted/40 p-5">
              <h2 className="font-heading text-xl font-semibold tracking-tight">
                Quer participar?
              </h2>
              <p className="mt-2 text-sm leading-6 text-app-ink-muted">
                Pedidos feitos pelo catálogo precisam ser aprovados pelo
                organizador. Se você recebeu um convite direto, use o link do
                convite para responder sem aguardar aprovação.
              </p>

              {participationStatus === "approved" ? (
                <div className="mt-4 rounded-app-lg border border-app-success/30 bg-app-success-soft p-4 text-sm leading-6 text-app-success-ink">
                  <p className="flex items-center gap-2 font-semibold">
                    <CircleCheck className="size-4" />
                    Você já participa deste evento.
                  </p>
                  <p className="mt-1">
                    Sua participação está registrada. Você pode acompanhar seus
                    eventos pela área do convidado.
                  </p>
                  <Link
                    className="mt-3 inline-flex font-semibold underline underline-offset-4"
                    href="/convidado"
                  >
                    Acessar minha área
                  </Link>
                </div>
              ) : participationStatus === "pending" ? (
                <div className="mt-4 space-y-3 rounded-app-lg border border-app-warning/35 bg-app-warning-soft p-4 text-sm leading-6 text-app-warning-ink">
                  <p>
                    Seu pedido para participar deste evento já foi enviado e
                    está aguardando a resposta do organizador. Você pode
                    acompanhar o status na área do convidado.
                  </p>
                  <Button
                    disabled={cancellingRequest}
                    onClick={() => void cancelParticipationRequest()}
                    size="sm"
                    variant="outline"
                  >
                    {cancellingRequest
                      ? "Cancelando..."
                      : "Cancelar solicitação"}
                  </Button>
                </div>
              ) : !event.allowOpenList || deadlinePassed ? (
                <p className="mt-4 rounded-app-lg bg-app-surface-muted p-3 text-sm leading-6 text-app-ink-muted">
                  {deadlinePassed
                    ? "O prazo de confirmação deste evento terminou."
                    : "O organizador encerrou os pedidos pelo catálogo."}
                </p>
              ) : authenticated ? (
                <form className="mt-4 space-y-3" onSubmit={requestParticipation}>
                  <Field htmlFor="guest-name" label="Seu nome" required>
                    <Input
                      autoComplete="name"
                      className="h-11"
                      id="guest-name"
                      onChange={(inputEvent) => setName(inputEvent.target.value)}
                      required
                      value={name}
                    />
                  </Field>
                  <Button className="w-full" disabled={submitting} type="submit">
                    {submitting ? "Enviando..." : "Solicitar participação"}
                  </Button>
                </form>
              ) : (
                <Button
                  className="mt-4 w-full"
                  onClick={() =>
                    router.push(
                      `/convidado/entrar?next=${encodeURIComponent(`/e/${reference}`)}`
                    )
                  }
                >
                  <LogIn className="size-4" />
                  Entrar para participar
                </Button>
              )}
            </section>
          </div>
        </article>
      </div>
    </main>
  );
}

export function PublicEventPage({ id, reference }: { id: string; reference: string }) {
  return (
    <Suspense
      fallback={<PageSpinner label="Carregando evento" />}
    >
      <EventContent id={id} reference={reference} />
    </Suspense>
  );
}