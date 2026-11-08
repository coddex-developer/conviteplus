"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { getGoogleMapsEmbedUrl } from "@/lib/google-maps";
import { getCompanionNotice } from "@/lib/companion-policy";
import { EventCore, GuestStatus } from "@/lib/event-management-types";

type GuestEventDetails = {
  event: EventCore;
  response: {
    name: string;
    status: GuestStatus;
    companionCount: number;
  };
};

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

function isResponseClosed(event: EventCore) {
  return (
    !!event.rsvpDeadline &&
    new Date(event.rsvpDeadline).getTime() <= Date.now()
  );
}

export function GuestEventDetailsClient({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [details, setDetails] = useState<GuestEventDetails | null>(null);
  const [status, setStatus] = useState<Exclude<GuestStatus, "pending"> | null>(
    null,
  );
  const [companionCount, setCompanionCount] = useState(0);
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
      router.replace("/guest/login");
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
        }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Não foi possível atualizar sua resposta.");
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
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <p className="text-sm text-muted-foreground" role="status">
          Carregando detalhes do evento...
        </p>
      </main>
    );
  }

  if (!details) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <section className="max-w-md rounded-3xl border border-border/70 bg-card p-8 text-center shadow-lg">
          <h1 className="font-heading text-2xl font-semibold">
            Evento indisponível
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Não foi possível encontrar este evento na sua lista.
          </p>
          <Link
            className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
            href="/guest/dashboard"
          >
            <ArrowLeft className="size-4" />
            Voltar para meus eventos
          </Link>
        </section>
      </main>
    );
  }

  const { event, response } = details;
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

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background">
      <div className="mx-auto w-full max-w-6xl px-4 pb-14 pt-6 sm:px-6 sm:pt-9">
        <Link
          className="mb-5 inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-muted-foreground transition hover:bg-card hover:text-primary"
          href="/guest/dashboard#my-events"
        >
          <ArrowLeft className="size-4" />
          Meus eventos
        </Link>

        <article className="overflow-hidden rounded-[1.75rem] border border-border/70 bg-card shadow-xl shadow-primary/5">
          <div
            className="relative flex min-h-72 items-end bg-cover bg-center sm:min-h-[440px]"
            style={{
              backgroundImage: `linear-gradient(0deg, rgb(15 23 42 / 82%), rgb(15 23 42 / 5%)), url("${event.image}")`,
            }}
          >
            <div className="w-full p-6 text-white sm:p-10">
              <span className="inline-flex rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
                {responseLabels[response.status]}
              </span>
              <p className="mt-4 text-sm font-semibold tracking-wide text-white/80">
                {formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}
              </p>
              <h1 className="mt-2 max-w-4xl font-heading text-3xl font-semibold sm:text-5xl">
                {event.eventName}
              </h1>
            </div>
          </div>

          <div className="grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.8fr)] lg:p-10">
            <div className="space-y-7">
              <section aria-labelledby="event-info-heading">
                <h2
                  className="font-heading text-2xl font-semibold"
                  id="event-info-heading"
                >
                  Informações do evento
                </h2>
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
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
                  {event.rsvpDeadline && (
                    <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4 sm:col-span-2">
                      <Clock3 className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          Prazo para responder
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {formatDateTime(event.rsvpDeadline)}
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4 sm:col-span-2">
                    <Check className="mt-0.5 size-5 shrink-0 text-primary" />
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
                    <UsersRound className="mt-0.5 size-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Acompanhantes
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {!event.allowCompanions ||
                        event.maxCompanionsPerGuest === 0
                          ? "Não permitidos"
                          : "Permitidos"}
                        {event.allowCompanions &&
                        event.maxCompanionsPerGuest != null &&
                        event.maxCompanionsPerGuest > 0
                          ? ` · até ${event.maxCompanionsPerGuest} por convidado`
                          : ""}
                      </p>
                      {event.allowCompanions &&
                        event.maxCompanionsPerGuest !== 0 &&
                        companionNotice && (
                          <p className="mt-1 text-sm leading-5 text-muted-foreground">
                            {companionNotice}
                          </p>
                        )}
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4 sm:col-span-2">
                    <Check className="mt-0.5 size-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Lista de convidados
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {event.allowOpenList
                          ? "Aberta para novos pedidos"
                          : "Fechada para novos pedidos"}
                      </p>
                      {!event.allowOpenList && (
                        <p className="mt-1 text-sm leading-5 text-muted-foreground">
                          Seu convite continua válido; você ainda pode atualizar
                          sua resposta enquanto o prazo estiver aberto.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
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
