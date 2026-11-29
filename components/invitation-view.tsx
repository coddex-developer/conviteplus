"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  useRouter,
} from "next/navigation";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { toast } from "sonner";
import {
  CalendarDays,
  CircleCheck,
  CircleExclamationPoint,
  Clock3,
  ClockExclamationPoint,
  ExternalLink,
  Info,
  MapPin,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { PublicNavbar } from "@/components/public-navbar";
import { getCompanionNotice } from "@/lib/companion-policy";
import type { CompanionPolicy } from "@/lib/event-management-types";
import { readRsvpDraft, writeRsvpDraft } from "@/lib/rsvp-draft";
import { getGoogleMapsEmbedUrl } from "@/lib/google-maps";

import { InvitationAppearance } from "@/components/invitation-appearance";
import { GuestGiftList } from "@/components/gift-list";
import type { InvitationDesign } from "@/lib/invitation-design";

export type InvitationViewEvent = {
  invitationDesign?: InvitationDesign | null;
  _id: string;
  image: string;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  locationUrl?: string;
  companionPolicy?: CompanionPolicy;
  companionNotice?: string;
  allowCompanions: boolean;
  maxCompanionsPerGuest: number | null;
  allowOpenList: boolean;
  allowRsvpChanges: boolean;
  rsvpDeadline?: string | null;
};
type RSVPStatus = "confirmed" | "maybe" | "declined";

const invitationPalettes = {
  classic: { border: "border-amber-400/70", panel: "bg-linear-to-br from-amber-50/80 to-card", cover: "from-amber-950/85 via-amber-900/15 to-transparent", badge: "bg-amber-900" },
  celebration: { border: "border-fuchsia-400/70", panel: "bg-linear-to-br from-fuchsia-100/70 to-card", cover: "from-fuchsia-950/85 via-fuchsia-800/15 to-transparent", badge: "bg-fuchsia-800" },
  garden: { border: "border-emerald-400/70", panel: "bg-linear-to-br from-emerald-100/70 to-card", cover: "from-emerald-950/85 via-emerald-800/15 to-transparent", badge: "bg-emerald-800" },
};

const responseOptions: {
  value: RSVPStatus;
  label: string;
  description: string;
}[] = [
  { value: "confirmed", label: "Vou", description: "" },
  { value: "maybe", label: "Talvez", description: "" },
  { value: "declined", label: "Não vou", description: "" },
];

type Props =
  | { id: string; invitationToken: string; loginReturnTo: string; previewEvent?: never }
  | { previewEvent: InvitationViewEvent; id?: never; invitationToken?: never; loginReturnTo?: never };

export function InvitationView({ id: routeId, invitationToken = "", loginReturnTo = "/", previewEvent }: Props) {
  const router = useRouter();
  const previewMode = Boolean(previewEvent);
  const id = routeId ?? previewEvent?._id ?? "";
  const [loadedInvite, setLoadedInvite] = useState<{ event: InvitationViewEvent; token: string } | null>(null);
  const event = previewEvent ?? (loadedInvite?.token === invitationToken && loadedInvite.event._id === id
    ? loadedInvite.event
    : null);
  const [loading, setLoading] = useState(true);
  const [checkingGuestSession, setCheckingGuestSession] = useState(!previewMode);
  const [loggedIn, setLoggedIn] = useState(false);
  const [now, setNow] = useState(0);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<RSVPStatus>("confirmed");
  const [companionCount, setCompanionCount] = useState(0);
  const [willBringCompanion, setWillBringCompanion] = useState(false);
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [dismissGoogleCard, setDismissGoogleCard] = useState(false);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);

  useEffect(() => {
    if (previewMode) return;
    let active = true;
    async function loadGuestSession() {
      try {
        const response = await fetch("/api/guest/auth/session", {
          cache: "no-store",
        });
        if (response.status === 401) return;
        const account = (await response.json()) as
          | { name: string; phone: string | null; email: string | null }
          | { message?: string };
        if (!response.ok || !("name" in account)) {
          throw new Error(
            !("phone" in account) && account.message
              ? account.message
              : "Não foi possível verificar sua conta.",
          );
        }
        if (active) {
          setName(account.name || "Convidado");
          setEmail(account.email ?? "");
          setLoggedIn(true);
        }
      } catch (sessionError) {
        toast.error("Não foi possível verificar sua conta", {
          description:
            sessionError instanceof Error
              ? sessionError.message
              : "Tente novamente.",
        });
      } finally {
        if (active) setCheckingGuestSession(false);
      }
    }
    void loadGuestSession();
    return () => {
      active = false;
    };
  }, [previewMode]);

  useEffect(() => {
    if (previewMode) return;
    let active = true;
    async function loadEvent() {
      try {
        if (!invitationToken) return;
        const response = await fetch(`/api/rsvp/${id}/invitation`, {
          cache: "no-store",
          headers: { "X-Invitation-Token": invitationToken },
        });
        if (!active) return;
        if (response.status === 404) {
          setNotFound(true);
          return;
        }
        const data = (await response.json()) as
          | InvitationViewEvent
          | { message?: string };
        if (!response.ok) {
          throw new Error(
            !("_id" in data) && data.message
              ? data.message
              : "Não foi possível carregar o convite.",
          );
        }
        setNotFound(false);
        setLoadedInvite({ event: data as InvitationViewEvent, token: invitationToken });
        setNow(Date.now());
      } catch (loadError) {
        if (!active) return;
        toast.error("Não foi possível carregar o convite", {
          description:
            loadError instanceof Error ? loadError.message : "Tente novamente.",
        });
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadEvent();
    return () => {
      active = false;
    };
  }, [id, invitationToken, previewMode]);

  useEffect(() => {
    if (previewMode) return;
    let active = true;
    async function loadGoogleOptions() {
      try {
        const response = await fetch("/api/guest/auth/google/options", {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as { enabled?: boolean };
        if (active) setGoogleOAuthEnabled(data.enabled === true);
      } catch {
        // Se não for possível consultar, mantém o card de Google oculto.
      }
    }
    loadGoogleOptions();
    return () => {
      active = false;
    };
  }, [previewMode]);

  useEffect(() => {
    if (previewMode) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [previewMode]);

  // Restaura o rascunho (nome, e-mail e resposta) ao voltar da tela de código.
  useEffect(() => {
    if (previewMode) return;
    const timer = window.setTimeout(() => {
      const draft = readRsvpDraft(id);
      if (!draft) return;
      setName(draft.name);
      setEmail(draft.email);
      setStatus(draft.status);
      setCompanionCount(draft.companionCount);
      setWillBringCompanion(draft.companionCount > 0);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [id, previewMode]);

  const closed =
    now > 0 &&
    !!event?.rsvpDeadline &&
    new Date(event.rsvpDeadline).getTime() <= now;
  const companionNotice = event
    ? getCompanionNotice(event.companionPolicy, event.companionNotice)
    : null;

  async function submitResponse(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (previewMode || !event) return;

    const codeHref = `/convite/${event._id}/codigo?token=${encodeURIComponent(invitationToken)}`;
    const effectiveCompanionCount =
      event.allowCompanions && status === "confirmed" && willBringCompanion
        ? companionCount
        : 0;

    if (!loggedIn) {
      if (!name.trim() || !email.trim()) {
        toast.error("Informe seu nome e e-mail");
        return;
      }

      // Se já existe um código válido para este e-mail, reaproveita em vez de
      // gastar um dos reenvios permitidos.
      const existingDraft = readRsvpDraft(event._id);
      if (
        existingDraft &&
        existingDraft.expiresAt > Date.now() &&
        existingDraft.email.trim().toLowerCase() === email.trim().toLowerCase()
      ) {
        writeRsvpDraft(event._id, {
          ...existingDraft,
          name,
          email,
          status,
          companionCount: effectiveCompanionCount,
        });
        toast.success("Código já enviado", {
          description: `Digite o código enviado para ${email}.`,
        });
        router.push(codeHref);
        return;
      }

      setSaving(true);
      try {
        const codeResponse = await fetch(`/api/rsvp/${event._id}/code`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, invitationToken }),
        });
        const codeResult = (await codeResponse.json()) as {
          message?: string;
          expiresInSec?: number;
          resendAvailableInSec?: number;
          remainingResends?: number;
        };
        if (!codeResponse.ok) {
          throw new Error(
            codeResult.message ?? "Não foi possível enviar o código.",
          );
        }
        const requestedAt = Date.now();
        writeRsvpDraft(event._id, {
          name,
          email,
          status,
          companionCount: effectiveCompanionCount,
          expiresAt: requestedAt + (codeResult.expiresInSec ?? 600) * 1000,
          resendAt:
            requestedAt + (codeResult.resendAvailableInSec ?? 30) * 1000,
          remainingResends: codeResult.remainingResends ?? 3,
        });
        toast.success("Código enviado", {
          description:
            "Digite o código de 6 dígitos na próxima tela para confirmar sua resposta.",
        });
        router.push(codeHref);
      } catch (error) {
        toast.error("Não foi possível enviar o código", {
          description:
            error instanceof Error ? error.message : "Tente novamente.",
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/rsvp/${event._id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          status,
          companionCount: effectiveCompanionCount,
          invitationToken,
        }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(
          data.message ?? "Não foi possível enviar sua resposta.",
        );
      }
      setSuccess(true);
      toast.success("Resposta registrada", {
        description: "Abrindo sua área para acompanhar os eventos.",
      });
      window.location.replace("/convidado");
    } catch (submitError) {
      toast.error("Não foi possível enviar sua resposta", {
        description:
          submitError instanceof Error
            ? submitError.message
            : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading && !previewMode) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <p className="text-sm text-muted-foreground">Carregando convite...</p>
      </main>
    );
  }

  if (notFound || !event) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="font-heading text-2xl font-semibold">
            Convite não encontrado
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Confira se o link recebido está correto.
          </p>
          <Link
            className="mt-5 inline-flex text-sm font-semibold text-primary"
            href="/"
          >
            Voltar para a página inicial
          </Link>
        </div>
      </main>
    );
  }

  const mapEmbedUrl = event.locationUrl
    ? getGoogleMapsEmbedUrl(
        event.locationUrl,
        `${event.addressOfEvent}, ${event.city}, ${event.state}`,
      )
    : null;

  const Container = previewMode ? "div" : "main";
  const palette = event.invitationDesign ? invitationPalettes[event.invitationDesign.accent ?? event.invitationDesign.template] : null;
  return (
    <Container onClickCapture={previewMode ? (event) => {
      if (event.target instanceof Element && event.target.closest("a")) event.preventDefault();
    } : undefined} className={(previewMode ? "rounded-app-xl " : "min-h-screen ") + "invitation-view bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background px-4 py-6 text-foreground sm:px-6 sm:py-10"}>
      <div className="@container mx-auto w-full max-w-5xl">
        {!previewMode && <PublicNavbar className="mb-6 border-b border-border/70 pb-4" />}

        <div className={`grid overflow-hidden rounded-[1.75rem] border bg-card shadow-xl shadow-primary/5 @min-[45rem]:grid-cols-[1fr_0.9fr] ${palette?.border ?? "border-border/70"}`}>
          <div className="relative min-h-120 bg-muted @min-[45rem]:min-h-full">
            <div
              aria-label={event.eventName}
              className="absolute inset-0 bg-cover bg-center"
              role="img"
              style={{ backgroundImage: `url("${event.image}")` }}
            />
            <div className={`absolute inset-0 bg-linear-to-t ${palette?.cover ?? "from-black/100 via-black/5 to-black/8"}`} />
            <span className={`absolute bottom-5 left-5 flex gap-1 rounded-full border border-white/30 px-3 py-1.5 text-xs font-medium text-white shadow-sm backdrop-blur-md ${palette?.badge ?? "bg-green-700"}`}>
              <CircleCheck size={18} /> Você está convidado
            </span>
            {/* <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-9">
              <p className="mt-3 flex gap-1 items-center text-sm md:text-md lg:text-lg text-white/85">
                <CalendarDays size={18} /> {formatEventDate(event.dateOfEvent)}{" "}
                · {event.timeOfEvent}
              </p>

              <p className="mt-1 flex gap-1 items-center text-xs md:text-md lg:text-lg text-white/85">
                <MapPin size={18} />
                {event.locationUrl ? (
                  <a
                    className="underline decoration-white/50 underline-offset-4 hover:text-white"
                    href={event.locationUrl}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {event.addressOfEvent} · {event.city}, {event.state}
                  </a>
                ) : (
                  <span>
                    {event.addressOfEvent} · {event.city}, {event.state}
                  </span>
                )}
              </p>
            </div> */}
          </div>

          <section className={`p-5 @min-[37rem]:p-8 @min-[61rem]:p-10 ${palette?.panel ?? ""}`}>
            {!previewMode && event.invitationDesign && <div className="mb-6"><InvitationAppearance design={event.invitationDesign} event={event} /></div>}
            {invitationToken && <GuestGiftList eventId={event._id} token={invitationToken} responded={success} />}
            {success ? (
              <div className="flex h-full flex-col justify-center py-6">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-xl text-emerald-700">
                  ✓
                </span>
                <h2 className="mt-5 font-heading text-2xl font-semibold">
                  Resposta recebida!
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Você pode consultar ou alterar sua resposta usando o e-mail
                  informado.
                </p>
                <Link
                  className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
                  href="/presenca"
                >
                  Acessar minhas presenças
                </Link>
              </div>
            ) : !invitationToken && !previewMode ? (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm leading-6 text-amber-950">
                Este convite não tem um link válido. Peça ao organizador para
                compartilhar novamente o link atualizado.
              </div>
            ) : closed ? (
              <div className="flex h-full flex-col justify-center py-6">
                <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                  Prazo encerrado
                </p>
                <h2 className="mt-3 font-heading text-2xl font-semibold">
                  As confirmações deste evento foram encerradas.
                </h2>

                {mapEmbedUrl && (
                  <section aria-labelledby="event-map-heading">
                    <div className="mb-3 flex flex-wrap items-end justify-between gap-3 mt-10">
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
                        className="h-64 w-full @min-[37rem]:h-80"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        src={mapEmbedUrl}
                        title={`Mapa do local: ${event.eventName}`}
                      />
                    </div>
                    <div className="py-3">
                      <h3 className="font-bold">Endereço:</h3>
                      <span>{event.addressOfEvent}</span>
                    </div>
                  </section>
                )}

                <hr />
                <p className="flex gap-1 items-center mx-auto bg-red-500/50 rounded-md p-1 w-full text-center mt-2 text-sm leading-6 justify-center">
                  <Info size={12} /> O prazo para alterar resposta terminou em {formatDateTime(event.rsvpDeadline!)}.
                </p>
                <Link href={"/convidado/entrar"} className="bg-blue-600 rounded-xl cursor-pointer text-white text-center py-3 mt-6" type="button">Para os convidados confirmados acesse aqui</Link>
              </div>
            ) : (
              <>
                <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                  Confirme sua presença
                </p>
                <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
                  {event.eventName}
                </h2>
                {previewMode && event.invitationDesign?.subtitle && (
                  <p className="mt-2 text-sm font-medium">{event.invitationDesign.subtitle}</p>
                )}
                {previewMode && event.invitationDesign?.blocks.includes("message") && event.invitationDesign.message && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{event.invitationDesign.message}</p>
                )}

                {/* INFORMAÇÕES DO EVENTO */}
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
                      {!event.allowRsvpChanges && event.rsvpDeadline && (
                        <>
                          <p className="mt-1 text-sm font-semibold">
                            Você pode alterar sua resposta
                          </p>
                          <p className="mt-1 text-sm leading-5 text-muted-foreground">
                            Até{" "}
                            <time dateTime={event.rsvpDeadline}>
                              {formatDateTime(event.rsvpDeadline)}
                            </time>
                            .
                          </p>
                        </>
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

                <p className="mt-8 -mb-5 text-md leading-6 font-semibold">
                  {loggedIn
                    ? "Sua conta foi reconhecida, escolha sua resposta para o evento."
                    : "Informe seus dados para o organizador preparar tudo com carinho."}
                </p>

                {!event.allowOpenList && (
                  <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm leading-5 text-amber-900">
                    A lista pública está fechada. Este convite direto continua
                    válido para você responder ao evento.
                  </p>
                )}

                {event.allowCompanions && event.maxCompanionsPerGuest === 0 ? (
                  <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm leading-5 text-amber-900">
                    Este evento não permite acompanhantes.
                  </p>
                ) : event.allowCompanions && companionNotice ? (
                  <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-foreground">
                    <MarkdownContent content={companionNotice} />
                    {event.maxCompanionsPerGuest != null && (
                      <p className="mt-2 text-sm leading-5">
                        Limite: {event.maxCompanionsPerGuest} acompanhante(s)
                        por convidado.
                      </p>
                    )}
                  </div>
                ) : null}

                <form className="mt-6 space-y-5" onSubmit={submitResponse}>
                  {checkingGuestSession ? (
                    <p
                      className="rounded-xl border border-border/70 bg-muted/40 p-3 text-sm text-muted-foreground"
                      role="status"
                    >
                      Verificando se você já está conectado...
                    </p>
                  ) : loggedIn ? (
                    <div className="space-y-3">
                      <div className="flex flex-col items-center gap-1 rounded-xl border border-emerald-500/20 bg-green-300/30 p-3 text-md text-emerald-900">
                        <p className="flex gap-1">
                          <ShieldCheck /> Conectado como:
                        </p>{" "}
                        <p>
                          <strong>{name}</strong>
                        </p>
                        {/* {email ? ` · ${email}` : ""} */}
                      </div>
                    </div>
                  ) : (
                    <>
                      <label className="block space-y-2 mt-10 text-sm font-medium">
                        Seu nome
                        <input
                          autoComplete="name"
                          className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                          onChange={(e) => setName(e.target.value)}
                          required
                          value={name}
                        />
                      </label>
                      <label className="block space-y-2 text-sm font-medium">
                        Seu e-mail
                        <input
                          autoComplete="email"
                          className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="voce@exemplo.com"
                          required
                          type="email"
                          value={email}
                        />
                        <span className="ml-1 flex gap-1 text-xs font-normal text-muted-foreground">
                          <CircleExclamationPoint size={15} /> Enviaremos um
                          código de confirmação para este e-mail.
                        </span>
                      </label>
                    </>
                  )}

                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">
                      Sua resposta
                    </legend>
                    <div className="grid grid-cols-3 gap-3">
                      {responseOptions.map((option) => (
                        <button
                          aria-pressed={status === option.value}
                          className={`rounded-xl border p-2.5 text-left transition ${
                            status === option.value
                              ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                              : "border-border hover:border-primary/30"
                          }`}
                          key={option.value}
                          onClick={() => setStatus(option.value)}
                          type="button"
                        >
                          <span className="block text-center text-md font-semibold">
                            {option.label}
                          </span>
                          {/* DESATIVADO */}
                          {/* <span className="mt-1 hidden text-[11px] leading-4 text-muted-foreground sm:block">
                            {option.description}
                          </span> */}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {event.allowCompanions && status === "confirmed" && (
                    <fieldset className="space-y-3">
                      <legend className="text-sm font-semibold">
                        Vai levar acompanhante?
                      </legend>
                      {event.maxCompanionsPerGuest === 0 ? (
                        <p
                          className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-950"
                          role="alert"
                        >
                          {/* Este evento não permite acompanhantes. */}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-3">
                          <label
                            className={`cursor-pointer rounded-xl border p-2.5 text-left transition focus-within:ring-2 focus-within:ring-primary/20 ${
                              willBringCompanion
                                ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                                : "border-border hover:border-primary/30"
                            }`}
                          >
                            <input
                              checked={willBringCompanion}
                              className="sr-only"
                              name="companion"
                              onChange={() => {
                                setWillBringCompanion(true);
                                setCompanionCount((count) =>
                                  Math.max(1, count),
                                );
                              }}
                              type="radio"
                            />
                            <span className="text-center block text-sm font-semibold">
                              Vou levar
                            </span>
                          </label>
                          <label
                            className={`cursor-pointer rounded-xl border p-2.5 text-left transition focus-within:ring-2 focus-within:ring-primary/20 ${
                              !willBringCompanion
                                ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                                : "border-border hover:border-primary/30"
                            }`}
                          >
                            <input
                              checked={!willBringCompanion}
                              className="sr-only"
                              name="companion"
                              onChange={() => {
                                setWillBringCompanion(false);
                                setCompanionCount(0);
                              }}
                              type="radio"
                            />
                            <span className="text-center block text-sm font-semibold">
                              Não vou levar
                            </span>
                          </label>
                        </div>
                      )}

                      {willBringCompanion &&
                        event.maxCompanionsPerGuest !== 0 && (
                          <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/40 p-3">
                            <div>
                              <p className="text-sm font-medium">
                                Quantas pessoas vão com você?
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Não inclua você na contagem.
                              </p>
                            </div>
                            <div
                              aria-label="Quantidade de acompanhantes"
                              className="flex items-center gap-3"
                            >
                              <button
                                aria-label="Diminuir acompanhantes"
                                className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-xl font-medium transition hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
                                disabled={companionCount <= 1}
                                onClick={() =>
                                  setCompanionCount((count) =>
                                    Math.max(1, count - 1),
                                  )
                                }
                                type="button"
                              >
                                −
                              </button>
                              <output
                                aria-live="polite"
                                className="min-w-5 text-center text-base font-semibold"
                              >
                                {companionCount}
                              </output>
                              <button
                                aria-label="Adicionar acompanhante"
                                className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-xl font-medium transition hover:border-primary/40"
                                onClick={() =>
                                  setCompanionCount((count) => count + 1)
                                }
                                disabled={
                                  companionCount >=
                                  (event.maxCompanionsPerGuest ??
                                    Number.MAX_SAFE_INTEGER)
                                }
                                type="button"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      {willBringCompanion &&
                        event.maxCompanionsPerGuest != null &&
                        event.maxCompanionsPerGuest > 0 &&
                        companionCount >= event.maxCompanionsPerGuest && (
                          <p
                            className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-950"
                            role="alert"
                          >
                            Você chegou ao limite de{" "}
                            {event.maxCompanionsPerGuest} acompanhante(s)
                            permitido(s) neste evento.
                          </p>
                        )}
                    </fieldset>
                  )}

                  <button
                    className="h-12 w-full rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/15 transition hover:opacity-90 disabled:opacity-60"
                    aria-disabled={previewMode || undefined}
                    disabled={saving || checkingGuestSession}
                    type="submit"
                  >
                    {saving
                      ? "Enviando..."
                      : loggedIn
                        ? "Enviar minha resposta"
                        : "Enviar código e resposta"}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      </div>

      {!previewMode && !loggedIn &&
        googleOAuthEnabled &&
        !success &&
        !dismissGoogleCard &&
        !checkingGuestSession &&
        !closed &&
        !notFound && (
          <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
            <div className="w-full max-w-sm rounded-2xl border border-border/70 bg-card p-4 shadow-xl shadow-primary/10">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold">
                  Quer responder mais rapidamente?
                </p>
                <button
                  aria-label="Fechar sugestão"
                  className="-mr-1 -mt-1 inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
                  onClick={() => setDismissGoogleCard(true)}
                  type="button"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </div>
              <form
                action="/api/guest/auth/google"
                method="get"
                className="mt-3"
              >
                <input name="mode" type="hidden" value="login" />
                <input name="next" type="hidden" value={loginReturnTo} />
                <button
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-background px-4 text-sm font-semibold shadow-sm transition hover:bg-muted"
                  type="submit"
                >
                  <svg
                    aria-hidden="true"
                    className="size-5"
                    viewBox="0 0 48 48"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.2 13.6 17.5 9.5 24 9.5Z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.1 5.4-4.5 7.1l7.3 5.7c4.3-4 6.9-9.9 6.9-17.3Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.4 28.7c-.6-1.4-.9-3-.9-4.7s.3-3.3.9-4.7l-7.8-6.1C.9 16.8 0 20.3 0 24s.9 7.2 2.6 10.8l7.8-6.1Z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.2 0 11.4-2 15.2-5.3l-7.3-5.7c-2 1.4-4.6 2.2-7.9 2.2-6.5 0-11.8-4.1-13.6-9.8l-7.8 6.1C6.5 43.6 14.6 48 24 48Z"
                    />
                  </svg>
                  Continuar com Google
                </button>
              </form>
            </div>
          </div>
        )}
    </Container>
  );
}
