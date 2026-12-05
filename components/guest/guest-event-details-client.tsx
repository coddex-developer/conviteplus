"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CircleHelp,
  Clock3,
  ClockExclamationPoint,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  X,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { dateStringInTimeZone } from "@/lib/timezone";
import { ClosedInvitation } from "@/components/closed-invitation";
import { PageSpinner } from "@/components/ui/page-spinner";
import { getGoogleMapsEmbedUrl } from "@/lib/google-maps";
import { getCompanionNotice } from "@/lib/companion-policy";
import { EventCore, GuestStatus } from "@/lib/event-management-types";
import { GuestEventDetails } from "./types/guestTypes";

const responseChoices: {
  status: Exclude<GuestStatus, "pending">;
  label: string;
}[] = [
  { status: "confirmed", label: "Vou" },
  { status: "maybe", label: "Talvez" },
  { status: "declined", label: "Não vou" },
];

const responseLabels: Record<GuestStatus, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  maybe: "Talvez",
  declined: "Não vou",
};

const responseStyles: Record<
  GuestStatus,
  { className: string; icon: typeof Check }
> = {
  pending: {
    className: "border-amber-200/80 bg-amber-50 text-amber-950",
    icon: Clock3,
  },
  confirmed: {
    className: "border-emerald-200/80 bg-emerald-50 text-emerald-950",
    icon: Check,
  },
  maybe: {
    className: "border-sky-200/80 bg-sky-50 text-sky-950",
    icon: CircleHelp,
  },
  declined: {
    className: "border-rose-200/80 bg-rose-50 text-rose-950",
    icon: X,
  },
};

export function isResponseClosed(event: EventCore) {
  return (
    !!event.rsvpDeadline && new Date(event.rsvpDeadline).getTime() <= Date.now()
  );
}

export function GuestEventDetailsClient({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [details, setDetails] = useState<GuestEventDetails | null>(null);
  const [status, setStatus] = useState<Exclude<GuestStatus, "pending"> | null>(
    null,
  );
  const [companionCount, setCompanionCount] = useState(0);
  const [childCompanionCount, setChildCompanionCount] = useState(0);
  const [willBringCompanion, setWillBringCompanion] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const draftDirty = useRef(false);
  const detailsRequestId = useRef(0);

  const loadDetails = useCallback(async () => {
    const requestId = ++detailsRequestId.current;
    const response = await fetch(`/api/guest/events/${eventId}`, {
      cache: "no-store",
    });
    const result = (await response.json()) as
      | GuestEventDetails
      | { message?: string };
    if (response.status === 401) {
      router.replace("/convidado/entrar");
      return;
    }
    if (!response.ok || !("event" in result)) {
      throw new Error(
        !("event" in result) && result.message
          ? result.message
          : "Não foi possível carregar os detalhes do evento.",
      );
    }
    if (requestId !== detailsRequestId.current) return;
    setDetails(result);
    if (!result.response || (result.event as EventCore & { deadlinePassed?: boolean }).deadlinePassed) return;
    const companionLimit = result.event.maxCompanionsPerGuest;
    const savedCompanionCount =
      !result.event.allowCompanions || companionLimit === 0
        ? 0
        : companionLimit == null
          ? result.response.companionCount
          : Math.min(result.response.companionCount, companionLimit);
    if (!draftDirty.current) {
      setStatus(
        result.response.status === "pending" ? null : result.response.status,
      );
      setCompanionCount(savedCompanionCount);
      setChildCompanionCount(Math.min(result.response.childCompanionCount ?? 0, savedCompanionCount));
      setWillBringCompanion(savedCompanionCount > 0);
      return;
    }

    setCompanionCount((count) =>
      !result.event.allowCompanions || companionLimit === 0
        ? 0
        : companionLimit == null
          ? count
          : Math.min(count, companionLimit),
    );
    if (!result.event.allowCompanions || companionLimit === 0) {
      setWillBringCompanion(false);
    }
  }, [eventId, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadDetails()
        .catch((error: unknown) => {
          toast.error("Não foi possível carregar o evento", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetails]);

  useEffect(() => {
    const refreshVisiblePage = () => {
      if (document.visibilityState === "visible" && !saving) {
        void loadDetails().catch((error: unknown) => {
          toast.error("Não foi possível atualizar as informações do evento", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        });
      }
    };
    const interval = window.setInterval(refreshVisiblePage, 30_000);
    window.addEventListener("focus", refreshVisiblePage);
    document.addEventListener("visibilitychange", refreshVisiblePage);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVisiblePage);
      document.removeEventListener("visibilitychange", refreshVisiblePage);
    };
  }, [loadDetails, saving]);

  async function saveResponse() {
    if (!details || !status) return;
    draftDirty.current = true;
    setSaving(true);
    try {
      const response = await fetch(`/api/rsvp/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          companionCount:
            status === "confirmed" &&
            details.event.allowCompanions &&
            details.event.maxCompanionsPerGuest !== 0 &&
            willBringCompanion
              ? companionCount
              : 0,
          childCompanionCount: status === "confirmed" && details.event.allowCompanions && details.event.maxCompanionsPerGuest !== 0 && willBringCompanion ? Math.min(childCompanionCount, companionCount) : 0,
        }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(
          result.message ?? "Não foi possível atualizar sua resposta.",
        );
      }

      toast.success("Resposta atualizada");
      draftDirty.current = false;
      await loadDetails();
    } catch (error) {
      toast.error("Não foi possível atualizar sua resposta", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <PageSpinner label="Carregando detalhes do evento" />;
  }

  if (!details) {
    return (
      <main className="app-scope flex min-h-[calc(100vh-15rem)] items-center justify-center bg-app-canvas px-4 text-app-ink">
        <section className="max-w-md rounded-[1.75rem] border border-app-line bg-app-surface p-8 text-center shadow-app-md">
          <h1 className="font-heading text-2xl font-semibold">
            Evento indisponível
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Não foi possível encontrar este evento na sua lista.
          </p>
          <Link
            className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            href="/convidado"
          >
            <ArrowLeft className="size-4" />
            Voltar para meus eventos
          </Link>
        </section>
      </main>
    );
  }

  const { event, response } = details;
  if (!response || (event as EventCore & { deadlinePassed?: boolean }).deadlinePassed || isResponseClosed(event)) return <main className="mx-auto max-w-xl px-4 py-10"><ClosedInvitation eventName={event.eventName} /></main>;
  const responseStyle = responseStyles[response.status];
  const ResponseIcon = responseStyle.icon;
  const responseClosed = isResponseClosed(event);
  const canEditResponse =
    !responseClosed &&
    (event.allowRsvpChanges !== false || response.status === "pending");
  const mapEmbedUrl = event.locationUrl
    ? getGoogleMapsEmbedUrl(
        event.locationUrl,
        `${event.addressOfEvent}, ${event.city}, ${event.state}`,
      )
    : null;
  const companionNotice = getCompanionNotice(
    event.companionPolicy,
    event.companionNotice,
  );
  const isEventDay = event.dateOfEvent === dateStringInTimeZone();
  const answers = response.answers ?? {};

  return (
    <main className="app-scope min-h-[calc(100vh-15rem)] bg-app-canvas text-app-ink">
      <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-6 sm:px-6 sm:pt-9">
        <Link
          className="mb-5 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-card hover:text-primary"
          href="/convidado#my-events"
        >
          <ArrowLeft className="size-4" />
          Meus eventos
        </Link>

        <article className="overflow-hidden rounded-[1.75rem] border border-border/70 bg-card shadow-xl shadow-primary/5">
          <div
            className="relative flex min-h-140 items-end bg-cover bg-center sm:min-h-[440px]"
            style={{
              backgroundImage: `linear-gradient(0deg, rgb(15 23 42 / 82%), rgb(15 23 42 / 5%)), url("${event.image}")`,
            }}
          >
            <div className="w-full p-6 text-white sm:p-10">
              <span
                className={`inline-flex items-center gap-3 rounded-2xl border px-3 py-1.5 shadow-lg backdrop-blur-md ${responseStyle.className}`}
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white/80 shadow-sm">
                  <ResponseIcon aria-hidden="true" className="size-5" />
                </span>
                <span className="text-left">
                  <span className="block text-[10px] font-bold tracking-[0.14em] uppercase opacity-70">
                    Sua resposta
                  </span>
                  <span className="mt-0.5 block text-base leading-tight font-bold sm:text-lg">
                    {responseLabels[response.status]}
                  </span>
                </span>
              </span>
            </div>
          </div>

          <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.8fr)] lg:p-10">
            <div className="space-y-7">
              <section aria-labelledby="event-info-heading">
                <h1
                  className="text-xs font-semibold tracking-[0.16em] text-primary uppercase"
                  id="event-info-heading"
                >
                  Informações do evento
                </h1>
                <h2 className="mt-2 max-w-4xl font-heading text-2xl font-semibold sm:text-5xl">
                  {event.eventName}
                </h2>

                <div className="mt-5 grid gap-3 grid-cols-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
                      <CalendarDays className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          Data
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {formatEventDate(event.dateOfEvent)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
                      <Clock3 className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          Horário
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {event.timeOfEvent}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-red-500/10 p-4 sm:col-span-2">
                    <ClockExclamationPoint className="mt-0.5 size-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Alteração de resposta
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {responseClosed
                          ? "Prazo de resposta encerrado"
                          : event.allowRsvpChanges
                            ? "Você pode alterar sua resposta"
                            : response.status === "pending"
                              ? "Você pode enviar sua primeira resposta"
                              : "Alterações desativadas pelo organizador"}
                      </p>
                      {event.allowRsvpChanges &&
                        !responseClosed &&
                        event.rsvpDeadline && (
                          <p className="mt-1 text-sm leading-5 text-muted-foreground">
                            Até {formatDateTime(event.rsvpDeadline)}.
                          </p>
                        )}
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4 sm:col-span-2">
                    <MapPin className="mt-0.5 size-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Endereço
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {event.locationUrl ? (
                          <a
                            className="underline decoration-primary/40 underline-offset-4 hover:text-primary"
                            href={event.locationUrl}
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            {event.addressOfEvent}
                          </a>
                        ) : (
                          event.addressOfEvent
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {event.city}, {event.state}
                      </p>
                    </div>
                  </div>
                  {event.allowCompanions && (
                    <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-amber-400/10 p-4 sm:col-span-2">
                      <UsersRound className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          Acompanhantes
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {event.maxCompanionsPerGuest === 0
                            ? "Não permitidos"
                            : "Permitidos"}
                          {event.maxCompanionsPerGuest != null &&
                          event.maxCompanionsPerGuest > 0
                            ? ` · até ${event.maxCompanionsPerGuest} por convidado`
                            : ""}
                        </p>
                        {event.maxCompanionsPerGuest !== 0 &&
                          companionNotice && (
                            <div className="mt-2 text-muted-foreground">
                              <MarkdownContent content={companionNotice} />
                            </div>
                          )}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-3xl border border-primary/15 bg-primary/5 p-5 sm:p-6" aria-labelledby="event-day-heading">
                <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">No dia do evento</p>
                <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 id="event-day-heading" className="font-heading text-2xl font-semibold">
                      {isEventDay ? "É hoje! Confira o essencial" : "Tudo à mão quando chegar o dia"}
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      {event.timeOfEvent} · {event.addressOfEvent}, {event.city} · horário de Brasília
                    </p>
                  </div>
                  <span className="inline-flex min-h-10 items-center rounded-full border border-primary/20 bg-card px-4 text-sm font-semibold">
                    {responseLabels[response.status]}
                    {response.status === "confirmed" && response.companionCount > 0 ? ` +${response.companionCount}` : ""}
                  </span>
                </div>
                {event.invitationDesign?.attentionMessage && (
                  <p className="mt-4 whitespace-pre-wrap rounded-2xl border border-amber-400/20 bg-amber-400/10 p-4 text-sm leading-6">
                    {event.invitationDesign.attentionMessage}
                  </p>
                )}
                {event.locationUrl && (
                  <a href={event.locationUrl} target="_blank" rel="noopener noreferrer"
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">
                    <MapPin className="size-4" /> Abrir rota
                  </a>
                )}
                {event.invitationDesign?.questions.some((question) => answers[question.id]) && (
                  <dl className="mt-4 grid gap-3 border-t border-primary/15 pt-4 sm:grid-cols-2">
                    {event.invitationDesign.questions.map((question) => answers[question.id] && (
                      <div key={question.id}>
                        <dt className="text-xs font-semibold text-muted-foreground">{question.prompt}</dt>
                        <dd className="mt-1 text-sm font-medium">{answers[question.id]}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </section>

              {mapEmbedUrl && (
                <section aria-labelledby="event-map-heading">
                  <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        className="font-heading text-xl font-semibold"
                        id="event-map-heading"
                      >
                        Como chegar
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Confira a localização do evento no mapa.
                      </p>
                    </div>
                    <a
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                      href={event.locationUrl || mapEmbedUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      Abrir no Google Maps
                      <ExternalLink className="size-4" />
                    </a>
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-border/70 bg-muted">
                    <iframe
                      allowFullScreen
                      className="h-64 w-full sm:h-80"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                      src={mapEmbedUrl}
                      title={`Mapa do local: ${event.eventName}`}
                    />
                  </div>
                </section>
              )}
            </div>

            <aside className="h-fit rounded-3xl border border-border/70 bg-muted/20 p-5 sm:p-6">
              <div>
                <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                  Sua presença
                </p>
                <h2 className="mt-2 font-heading text-xl font-semibold">
                  {response.name}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Resposta atual:{" "}
                  <span className="font-semibold text-foreground">
                    {responseLabels[response.status]}
                  </span>
                </p>
              </div>

              {canEditResponse ? (
                <div className="mt-5 space-y-4">
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">
                      Atualizar resposta
                    </legend>
                    <div className="grid gap-2">
                      {responseChoices.map((choice) => (
                        <button
                          aria-pressed={status === choice.status}
                          className={`flex min-h-11 items-center justify-between rounded-xl border px-3.5 text-sm font-semibold transition ${
                            status === choice.status
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-card hover:border-primary/40"
                          }`}
                          key={choice.status}
                          onClick={() => {
                            draftDirty.current = true;
                            setStatus(choice.status);
                          }}
                          type="button"
                        >
                          {choice.label}
                          {status === choice.status && (
                            <Check className="size-4" />
                          )}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {event.allowCompanions && status === "confirmed" && (
                    <fieldset className="space-y-3">
                      <legend className="text-sm font-semibold">
                        Vai levar acompanhantes?
                      </legend>
                      {event.maxCompanionsPerGuest === 0 ? (
                        <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-950">
                          Este evento não permite acompanhantes.
                        </p>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            {[
                              { value: true, label: "Vou levar" },
                              { value: false, label: "Não vou levar" },
                            ].map((choice) => (
                              <label
                                className={`flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 text-sm font-semibold transition ${
                                  willBringCompanion === choice.value
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border bg-card hover:border-primary/40"
                                }`}
                                key={choice.label}
                              >
                                <input
                                  checked={willBringCompanion === choice.value}
                                  className="sr-only"
                                  name="guest-companion"
                                  onChange={() => {
                                    draftDirty.current = true;
                                    setWillBringCompanion(choice.value);
                                    setCompanionCount(choice.value ? 1 : 0);
                                  }}
                                  type="radio"
                                />
                                {choice.label}
                              </label>
                            ))}
                          </div>
                          {willBringCompanion && (
                            <div className="flex items-center justify-between rounded-xl border border-border bg-card p-3">
                              <div>
                                <p className="text-sm font-semibold">
                                  Quantas pessoas vão com você?
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Não inclua você na contagem.
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <Button
                                  aria-label="Remover acompanhante"
                                  disabled={companionCount <= 1 || saving}
                                  onClick={() => {
                                    draftDirty.current = true;
                                    setCompanionCount((count) =>
                                      Math.max(1, count - 1),
                                    );
                                  }}
                                  size="icon"
                                  type="button"
                                  variant="outline"
                                >
                                  <Minus className="size-4" />
                                </Button>
                                <span className="w-6 text-center text-sm font-semibold">
                                  {companionCount}
                                </span>
                                <Button
                                  aria-label="Adicionar acompanhante"
                                  disabled={
                                    saving ||
                                    (event.maxCompanionsPerGuest != null &&
                                      companionCount >=
                                        event.maxCompanionsPerGuest)
                                  }
                                  onClick={() => {
                                    draftDirty.current = true;
                                    setCompanionCount((count) => count + 1);
                                  }}
                                  size="icon"
                                  type="button"
                                  variant="outline"
                                >
                                  <Plus className="size-4" />
                                </Button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                      {willBringCompanion && companionCount > 0 && (
                        <label className="grid gap-1 text-sm">
                          Crianças entre os acompanhantes
                          <input type="number" min={0} max={companionCount} step={1} disabled={saving} value={Math.min(childCompanionCount, companionCount)} className="rounded-lg border border-border bg-card p-2" onChange={(event) => { draftDirty.current = true; setChildCompanionCount(Math.max(0, Math.min(companionCount, Math.trunc(Number(event.target.value) || 0)))); }} />
                          <small>{companionCount - Math.min(childCompanionCount, companionCount)} adulto(s) e {Math.min(childCompanionCount, companionCount)} criança(s) acompanhantes.</small>
                        </label>
                      )}
                    </fieldset>
                  )}

                  <Button
                    className="w-full"
                    disabled={!status || saving}
                    onClick={() => void saveResponse()}
                  >
                    {saving ? "Salvando..." : "Salvar resposta"}
                  </Button>
                </div>
              ) : (
                <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-sm leading-6 text-amber-900">
                  {responseClosed
                    ? "O prazo para responder já terminou."
                    : "O organizador desativou alterações na resposta."}
                </p>
              )}
            </aside>
          </div>
        </article>
      </div>
    </main>
  );
}
