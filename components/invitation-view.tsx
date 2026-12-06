"use client";

import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { formatDateTime } from "@/lib/date-format";
import { toast } from "sonner";
import {
  Check,
  Clock3,
  ExternalLink,
  Info,
  ShieldCheck,
  X,
} from "lucide-react";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { PublicNavbar } from "@/components/public-navbar";
import { getCompanionNotice } from "@/lib/companion-policy";
import { formatBrazilianPhone } from "@/lib/phone";
import type { CompanionPolicy } from "@/lib/event-management-types";
import { clearRsvpDraft, readRsvpDraft } from "@/lib/rsvp-draft";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { GuestGiftList, PreviewGiftList } from "@/components/gift-list";
import { ConfirmationEffect } from "@/components/confirmation-effect";
import { DEFAULT_INVITATION_DESIGN, type InvitationDesign } from "@/lib/invitation-design";
import { PageSpinner } from "@/components/ui/page-spinner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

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
  publicContactPhone?: string | null;
  companionPolicy?: CompanionPolicy;
  companionNotice?: string;
  allowCompanions: boolean;
  maxCompanionsPerGuest: number | null;
  allowOpenList: boolean;
  allowRsvpChanges: boolean;
  rsvpDeadline?: string | null;
  previewGifts?: { name: string; description: string; quantity: number }[];
};
type RSVPStatus = "confirmed" | "maybe" | "declined";

const responseOptions: {
  value: RSVPStatus;
  label: string;
}[] = [
  { value: "confirmed", label: "Eu vou" },
  { value: "maybe", label: "Talvez" },
  { value: "declined", label: "Não vou" },
];

type Props =
  | { id: string; invitationToken: string; loginReturnTo: string; dashboardMode?: boolean; previewEvent?: never; effectRun?: never }
  | { previewEvent: InvitationViewEvent; id?: never; invitationToken?: never; loginReturnTo?: never; dashboardMode?: never; effectRun?: number };

export function InvitationView({ id: routeId, invitationToken = "", loginReturnTo = "/", previewEvent, effectRun = 0, dashboardMode = false }: Props) {
  const previewMode = Boolean(previewEvent);
  const id = routeId ?? previewEvent?._id ?? "";
  const [loadedInvite, setLoadedInvite] = useState<{ event: InvitationViewEvent; token: string } | null>(null);
  const event = previewEvent ?? (loadedInvite?.token === invitationToken && loadedInvite.event._id === id
    ? loadedInvite.event
    : null);
  const [loading, setLoading] = useState(true);
  const [checkingGuestSession, setCheckingGuestSession] = useState(!previewMode && !dashboardMode);
  const [loggedIn, setLoggedIn] = useState(dashboardMode);
  const [now, setNow] = useState(0);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<RSVPStatus | null>(null);
  const [companionCount, setCompanionCount] = useState(0);
  const [childCompanionCount, setChildCompanionCount] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [willBringCompanion, setWillBringCompanion] = useState(false);
  const [success, setSuccess] = useState(false);
  const [giftsOpen, setGiftsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const [notFound, setNotFound] = useState(false);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");

  useEffect(() => {
    if (previewMode || dashboardMode) return;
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
  }, [previewMode, dashboardMode]);

  useEffect(() => {
    if (previewMode) return;
    let active = true;
    async function loadEvent() {
      try {
        if (!invitationToken && !dashboardMode) return;
        const response = await fetch(dashboardMode ? `/api/guest/events/${id}` : `/api/rsvp/${id}/invitation`, {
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
        if (dashboardMode) {
          const details = data as unknown as { event: InvitationViewEvent; response: { name: string; status: RSVPStatus | "pending"; companionCount: number; childCompanionCount?: number; answers?: Record<string, string> } };
          setLoadedInvite({ event: details.event, token: invitationToken });
          setName(details.response.name || "Convidado");
          setStatus(details.response.status === "pending" ? null : details.response.status);
          const count = details.event.allowCompanions && details.response.status === "confirmed" ? Math.min(details.response.companionCount ?? 0, details.event.maxCompanionsPerGuest ?? Number.MAX_SAFE_INTEGER) : 0;
          setCompanionCount(count);
          setChildCompanionCount(Math.min(details.response.childCompanionCount ?? 0, count));
          setWillBringCompanion(count > 0);
          setAnswers(details.response.answers ?? {});
          setSuccess(details.response.status !== "pending");
        } else setLoadedInvite({ event: data as InvitationViewEvent, token: invitationToken });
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
  }, [id, invitationToken, previewMode, dashboardMode]);

  useEffect(() => {
    if (previewMode || dashboardMode) return;
    let active = true;
    async function loadGoogleOptions() {
      try {
        const response = await fetch("/api/guest/auth/google/options", {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as { enabled?: boolean; clientId?: string };
        if (active) {
          setGoogleOAuthEnabled(data.enabled === true);
          setGoogleClientId(typeof data.clientId === "string" ? data.clientId : "");
        }
      } catch {
        // Se não for possível consultar, mantém o card de Google oculto.
      }
    }
    loadGoogleOptions();
    return () => {
      active = false;
    };
  }, [previewMode, dashboardMode]);

  useEffect(() => {
    if (previewMode || checkingGuestSession || loggedIn || !event || !googleOAuthEnabled || !googleClientId) return;
    const googleWindow = window as typeof window & {
      google?: {
        accounts: {
          id: {
            initialize: (options: {
              client_id: string;
              callback: (response: { credential?: string }) => void;
              auto_select?: boolean;
              cancel_on_tap_outside?: boolean;
              use_fedcm_for_prompt?: boolean;
              itp_support?: boolean;
            }) => void;
            prompt: () => void;
            cancel: () => void;
          };
        };
      };
    };
    let active = true;
    let prompted = false;
    function startOneTap() {
      if (!active || prompted || !googleWindow.google) return;
      prompted = true;
      googleWindow.google.accounts.id.initialize({
        client_id: googleClientId,
        auto_select: false,
        cancel_on_tap_outside: false,
        itp_support: true,
        use_fedcm_for_prompt: true,
        callback: async ({ credential }) => {
          if (!active || !credential) return;
          try {
            const response = await fetch("/api/guest/auth/google/one-tap", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ credential, next: loginReturnTo }),
            });
            const result = await response.json() as { next?: string; name?: string; message?: string };
            if (!response.ok) throw new Error(result.message ?? "Não foi possível entrar com Google.");
            toast.success("Conta reconhecida", { description: result.name ? `Olá, ${result.name}.` : undefined });
            window.location.replace(result.next ?? loginReturnTo);
          } catch (error) {
            toast.error("Não foi possível usar o Google One Tap", {
              description: error instanceof Error ? error.message : "Use o botão Continuar com Google.",
            });
          }
        },
      });
      googleWindow.google.accounts.id.prompt();
    }
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      if (googleWindow.google) startOneTap();
      else existing.addEventListener("load", startOneTap, { once: true });
    } else {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = startOneTap;
      document.head.appendChild(script);
    }
    return () => {
      active = false;
      if (prompted) googleWindow.google?.accounts.id.cancel();
    };
  }, [checkingGuestSession, event, googleClientId, googleOAuthEnabled, loggedIn, loginReturnTo, previewMode]);

  useEffect(() => {
    if (previewMode) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [previewMode]);

  // Restaura o rascunho (nome, e-mail e resposta) ao voltar da tela de código.
  useEffect(() => {
    if (previewMode || dashboardMode) return;
    const timer = window.setTimeout(() => {
      const draft = readRsvpDraft(id);
      if (!draft) return;
      setStatus(draft.status);
      setCompanionCount(draft.companionCount);
      setChildCompanionCount(0);
      setWillBringCompanion(draft.companionCount > 0);
      setAnswers(draft.answers ?? {});
    }, 0);
    return () => window.clearTimeout(timer);
  }, [id, previewMode, dashboardMode]);

  const closed =
    now > 0 &&
    !!event?.rsvpDeadline &&
    new Date(event.rsvpDeadline).getTime() <= now;
  const companionNotice = event
    ? getCompanionNotice(event.companionPolicy, event.companionNotice)
    : null;

  async function submitResponse(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (previewMode || !event || submittingRef.current) return;
    if (!status) {
      toast.error("Escolha uma resposta antes de continuar");
      return;
    }
    submittingRef.current = true;

    const effectiveCompanionCount =
      event.allowCompanions && status === "confirmed" && willBringCompanion
        ? companionCount
        : 0;

    if (!loggedIn || checkingGuestSession) {
      submittingRef.current = false;
      toast.error("Entre na sua conta antes de enviar uma resposta.");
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
          childCompanionCount: Math.min(childCompanionCount, effectiveCompanionCount),
          invitationToken,
          answers,
        }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(
          data.message ?? "Não foi possível enviar sua resposta.",
        );
      }
      setSuccess(true);
      window.dispatchEvent(new Event("guest-notifications-changed"));
      clearRsvpDraft(event._id);
      toast.success("Resposta registrada", {
        description: status === "confirmed"
          ? "Sua presença foi confirmada."
          : status === "maybe"
            ? "Registramos sua resposta como talvez."
            : "Registramos que você não poderá comparecer.",
      });
    } catch (submitError) {
      toast.error("Não foi possível enviar sua resposta", {
        description:
          submitError instanceof Error
            ? submitError.message
            : "Tente novamente.",
      });
    } finally {
      setSaving(false);
      submittingRef.current = false;
    }
  }

  if (loading && !previewMode) {
    return <PageSpinner label="Carregando convite" />;
  }

  if (notFound || !event) {
    return (
      <main className="app-scope flex min-h-screen items-center justify-center bg-app-canvas px-4 text-app-ink">
        <div className="max-w-md rounded-[1.75rem] border border-app-line bg-app-surface p-8 text-center shadow-app-md">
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

  const Container = previewMode ? "div" : "main";
  const invitationDesign = event.invitationDesign ?? DEFAULT_INVITATION_DESIGN;
  const selectedEffect = invitationDesign.effect;
  const showEffect = selectedEffect !== "none" && (previewMode ? effectRun > 0 : success && status === "confirmed");
  const canViewGifts = invitationDesign.giftsEnabled && !closed && (previewMode || Boolean(invitationToken) || dashboardMode);
  const giftColors = invitationDesign.colors;
  const giftTheme = {
    "--app-canvas": giftColors.background,
    "--app-surface": giftColors.card,
    "--app-surface-muted": `color-mix(in srgb, ${giftColors.card} 92%, ${giftColors.text})`,
    "--app-ink": giftColors.text,
    "--app-ink-muted": `color-mix(in srgb, ${giftColors.text} 82%, ${giftColors.card})`,
    "--app-line": `color-mix(in srgb, ${giftColors.text} 19%, ${giftColors.card})`,
    "--app-line-strong": `color-mix(in srgb, ${giftColors.text} 35%, ${giftColors.card})`,
    "--app-brand": giftColors.button,
    "--app-brand-ink": giftColors.text,
    "--app-brand-soft": `color-mix(in srgb, ${giftColors.button} 12%, ${giftColors.card})`,
    "--app-ring": giftColors.button,
  } as React.CSSProperties;

  return (
    <Dialog open={giftsOpen && canViewGifts} onOpenChange={setGiftsOpen}>
    <Container
      className={`app-scope invitation-view ${previewMode ? "invitation-view--preview relative isolate overflow-hidden" : "min-h-screen"}`}
      onClickCapture={previewMode ? (click) => {
        if (click.target instanceof Element && click.target.closest("a")) click.preventDefault();
      } : undefined}
    >
      {!previewMode && !dashboardMode && (
        <PublicNavbar
          className="invitation-public-navbar"
          loginReturnTo={loginReturnTo}
          onLogout={() => {
            setLoggedIn(false);
            setName("");
            setStatus(null);
            setCompanionCount(0);
            setChildCompanionCount(0);
            setWillBringCompanion(false);
            setAnswers({});
            setSuccess(false);
            clearRsvpDraft(id);
          }}
        />
      )}

      {dashboardMode && <div className="mx-auto max-w-7xl px-4 pt-4"><Link className="text-sm font-semibold text-app-brand-ink" href="/convidado/convites">Voltar aos meus convites</Link></div>}
      <div className="invitation-page @container">
        <div className="invitation-page__grid">
          <div className="invitation-page__editorial">
            <InvitationAppearance design={invitationDesign} event={event} showGiftAction={canViewGifts} />
          </div>

          <section
            aria-labelledby="invitation-rsvp-title"
            className="invitation-rsvp-panel"
            style={{
              "--rsvp-card": invitationDesign.colors.card,
              "--rsvp-text": invitationDesign.colors.text,
              "--rsvp-accent": invitationDesign.colors.button,
            } as React.CSSProperties}
          >
            {success ? (
              <div className="invitation-rsvp-panel__result">
                <span className="invitation-rsvp-panel__result-icon">
                  {status === "declined" ? <X aria-hidden="true" /> : <Check aria-hidden="true" />}
                </span>
                <p className="invitation-rsvp-panel__eyebrow">Resposta registrada</p>
                <h2 id="invitation-rsvp-title">
                  {status === "confirmed"
                    ? "Presença confirmada!"
                    : status === "maybe"
                      ? "Resposta registrada: talvez"
                      : "Resposta registrada: não vou"}
                </h2>
                <p>
                  {status === "confirmed"
                    ? `Sua participação foi registrada${companionCount > 0 ? ` para ${companionCount + 1} pessoas, incluindo você.` : " para você."}`
                    : "Sua resposta ficou salva na sua conta."}
                </p>
                {dashboardMode ? (!closed && event.allowRsvpChanges && <button className="invitation-rsvp-panel__primary" type="button" onClick={() => setSuccess(false)}>Alterar minha resposta</button>) : <Link className="invitation-rsvp-panel__primary" href="/convidado">Ir para minha área</Link>}
                {dashboardMode && (closed || !event.allowRsvpChanges) && <p>As alterações de resposta estão encerradas para este evento.</p>}
              </div>
            ) : !invitationToken && !previewMode && !dashboardMode ? (
              <div className="invitation-rsvp-panel__state">
                <Info aria-hidden="true" />
                <h2 id="invitation-rsvp-title">Este link não está completo</h2>
                <p>Peça ao organizador para compartilhar novamente o convite atualizado.</p>
                <Link className="invitation-rsvp-panel__link" href="/">Voltar para a página inicial</Link>
              </div>
            ) : closed ? (
              <div className="invitation-rsvp-panel__state">
                <Clock3 aria-hidden="true" />
                <p className="invitation-rsvp-panel__eyebrow">Prazo encerrado</p>
                <h2 id="invitation-rsvp-title">As confirmações deste evento foram encerradas.</h2>
                <p>
                  O prazo terminou em{" "}
                  <time dateTime={event.rsvpDeadline ?? undefined}>
                    {formatDateTime(event.rsvpDeadline!)}
                  </time>
                  .
                </p>
                {event.locationUrl && (
                  <a className="invitation-rsvp-panel__link" href={event.locationUrl} rel="noopener noreferrer" target="_blank">
                    Ver localização <ExternalLink aria-hidden="true" className="size-4" />
                  </a>
                )}
                <Link className="invitation-rsvp-panel__primary" href={dashboardMode ? "/convidado/convites" : "/convidado/entrar"}>
                  {dashboardMode ? "Meus convites" : "Acessar minha área"}
                </Link>
              </div>
            ) : (
              <>
                <div className="invitation-rsvp-panel__heading">
                  <h2 id="invitation-rsvp-title">Podemos contar com você?</h2>
                  <p>Sua presença tornará esse momento ainda mais especial.</p>
                </div>

                {!event.allowOpenList && (
                  <p className="invitation-rsvp-panel__quiet">
                    A lista pública está fechada. Este convite direto continua válido para você.
                  </p>
                )}

                {!previewMode && checkingGuestSession ? (
                  <PageSpinner mode="section" label="Verificando sua conta" />
                ) : !previewMode && !loggedIn ? (
                  <div className="invitation-auth space-y-3">
                    <div className="invitation-auth__heading">
                      <ShieldCheck aria-hidden="true" />
                      <div>
                        <strong>Entre para responder ao convite</strong>
                        <p>Acesse ou crie sua conta antes de preencher a confirmação de presença.</p>
                      </div>
                    </div>
                    {googleOAuthEnabled && (
                      <a className="invitation-rsvp-panel__primary"
                        href={`/api/guest/auth/google?mode=login&next=${encodeURIComponent(loginReturnTo)}`}>
                        <GoogleIcon /> Continuar com Google
                      </a>
                    )}
                    <Link className="invitation-rsvp-panel__link"
                      href={`/convidado/entrar?next=${encodeURIComponent(loginReturnTo)}`}>
                      Acessar ou criar minha conta
                    </Link>
                  </div>
                ) : (
                <form className="invitation-rsvp-form" onSubmit={submitResponse}>
                  <fieldset>
                    <legend className="sr-only">Escolha sua resposta</legend>
                    <div className="invitation-response-options">
                      {responseOptions.map((option) => {
                        const selected = status === option.value;
                        const Icon = option.value === "confirmed" ? Check : option.value === "maybe" ? Clock3 : X;
                        return (
                          <button
                            aria-pressed={selected}
                            className="invitation-response-option"
                            data-status={option.value}
                            data-selected={selected ? "true" : undefined}
                            key={option.value}
                            onClick={() => {
                              setStatus(option.value);
                              if (option.value !== "confirmed") {
                                setWillBringCompanion(false);
                                setCompanionCount(0);
                                 setChildCompanionCount(0);
                              }
                            }}
                            type="button"
                          >
                            <Icon aria-hidden="true" />
                            <span>{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  {status === "confirmed" && event.allowCompanions && (
                    <section className="invitation-companions" aria-labelledby="invitation-companions-title">
                      <h3 id="invitation-companions-title">Acompanhantes</h3>
                      {event.maxCompanionsPerGuest === 0 ? (
                        <p>Este é um convite individual, sem acompanhantes.</p>
                      ) : (
                        <>
                          {companionNotice && <MarkdownContent content={companionNotice} />}
                          <fieldset>
                            <legend>Vai levar alguém?</legend>
                            <div className="invitation-companion-choices">
                              <label>
                                <input
                                  checked={willBringCompanion}
                                  name="companion"
                                  onChange={() => {
                                    setWillBringCompanion(true);
                                    setCompanionCount((count) => Math.max(1, count));
                                  }}
                                  type="radio"
                                />
                                Sim
                              </label>
                              <label>
                                <input
                                  checked={!willBringCompanion}
                                  name="companion"
                                  onChange={() => {
                                    setWillBringCompanion(false);
                                    setCompanionCount(0);
                                 setChildCompanionCount(0);
                                  }}
                                  type="radio"
                                />
                                Não
                              </label>
                            </div>
                          </fieldset>

                          {willBringCompanion && (
                            <div className="invitation-companion-counter">
                              <div>
                                <strong>Quantidade</strong>
                                <span>Não inclua você na contagem.</span>
                              </div>
                              <div aria-label="Quantidade de acompanhantes" className="invitation-counter">
                                <button
                                  aria-label="Diminuir acompanhantes"
                                  disabled={companionCount <= 1}
                                  onClick={() => {
                                    const nextCount = Math.max(1, companionCount - 1);
                                    setCompanionCount(nextCount);
                                    setChildCompanionCount(count => Math.min(count, nextCount));
                                  }}
                                  type="button"
                                >
                                  −
                                </button>
                                <output aria-live="polite">{companionCount}</output>
                                <button
                                  aria-label="Adicionar acompanhante"
                                  disabled={companionCount >= (event.maxCompanionsPerGuest ?? Number.MAX_SAFE_INTEGER)}
                                  onClick={() => setCompanionCount((count) => count + 1)}
                                  type="button"
                                >
                                  +
                                </button>
                              </div>
                              <small>
                                Total: {companionCount + 1} {companionCount + 1 === 1 ? "pessoa" : "pessoas"}, incluindo você.
                              </small>
                              <fieldset className="mt-3">
                                <legend>Vai levar crianças?</legend>
                                <div className="invitation-companion-choices">
                                  <label>
                                    <input type="radio" name="child-companion" checked={childCompanionCount > 0} onChange={() => setChildCompanionCount(count => Math.min(companionCount, Math.max(1, count)))} />
                                    Sim
                                  </label>
                                  <label>
                                    <input type="radio" name="child-companion" checked={childCompanionCount === 0} onChange={() => setChildCompanionCount(0)} />
                                    Não
                                  </label>
                                </div>
                              </fieldset>
                              {childCompanionCount > 0 && (
                                <div className="invitation-companion-counter">
                                  <div><strong>Quantidade de crianças</strong><span>Entre os acompanhantes informados.</span></div>
                                  <div aria-label="Quantidade de crianças" className="invitation-counter">
                                    <button aria-label="Diminuir crianças" disabled={childCompanionCount <= 1} onClick={() => setChildCompanionCount(count => Math.max(1, count - 1))} type="button">−</button>
                                    <output aria-live="polite">{childCompanionCount}</output>
                                    <button aria-label="Adicionar criança" disabled={childCompanionCount >= companionCount} onClick={() => setChildCompanionCount(count => Math.min(companionCount, count + 1))} type="button">+</button>
                                  </div>
                                </div>
                              )}
                              <small>{companionCount - childCompanionCount} adulto(s) e {childCompanionCount} criança(s) acompanhantes.</small>
                            </div>
                          )}
                          {event.maxCompanionsPerGuest !== null && (
                            <small>Limite de {event.maxCompanionsPerGuest} acompanhante(s) por convidado.</small>
                          )}
                        </>
                      )}
                    </section>
                  )}

                  {invitationDesign.questions.map((question) => (
                    <label className="invitation-field" key={question.id}>
                      <span>
                        {question.prompt}
                        {question.required && <b aria-hidden="true"> *</b>}
                      </span>
                      {question.type === "choice" ? (
                        <select
                          required={question.required}
                          value={answers[question.id] ?? ""}
                          onChange={(change) => setAnswers((current) => ({ ...current, [question.id]: change.target.value }))}
                        >
                          <option value="">Selecione</option>
                          {question.options.map((option) => <option key={option} value={option}>{option}</option>)}
                        </select>
                      ) : (
                        <textarea
                          maxLength={500}
                          required={question.required}
                          value={answers[question.id] ?? ""}
                          onChange={(change) => setAnswers((current) => ({ ...current, [question.id]: change.target.value }))}
                        />
                      )}
                    </label>
                  ))}

                  {!previewMode && (
                     <div className="invitation-auth">
                       <p className="invitation-auth__signed-in">
                         <ShieldCheck aria-hidden="true" />
                         <span><small>Conectado como</small><strong>{name}</strong></span>
                       </p>
                     </div>
                   )}
                   <button
                     className="invitation-rsvp-panel__primary"
                     disabled={saving || checkingGuestSession || !status}
                     type="submit"
                   >
                     {saving ? "Enviando..." : "Enviar minha resposta"}
                   </button>

                  {event.rsvpDeadline && (
                    <p className="invitation-rsvp-panel__deadline">
                      Confirmações até{" "}
                      <time dateTime={event.rsvpDeadline}>{formatDateTime(event.rsvpDeadline)}</time>.
                    </p>
                  )}
                  {event.allowRsvpChanges && (
                    <p className="invitation-rsvp-panel__deadline">Você poderá revisar a resposta na sua área de convidado.</p>
                  )}
                </form>
                )}
              </>
            )}
          </section>
        </div>

        {canViewGifts && giftsOpen && (
          <DialogContent style={giftTheme} className="invitation-gift-dialog sm:max-w-xl" showCloseButton>
            <DialogHeader className="pr-8">
              <DialogTitle>Lista de presentes</DialogTitle>
              <DialogDescription>{previewMode ? "Prévia da lista. Nenhuma reserva será realizada." : "Confira as sugestões do organizador e escolha seu presente."}</DialogDescription>
            </DialogHeader>
            {previewMode
              ? <PreviewGiftList items={event.previewGifts ?? []} embedded />
              : <GuestGiftList eventId={event._id} token={invitationToken} responded={success} embedded />}
          </DialogContent>
        )}

        {!previewMode && event.publicContactPhone && (
          <section className="mx-auto mt-6 max-w-xl rounded-app-xl border border-app-line bg-app-surface p-5 text-app-ink">
            <h2 className="font-heading text-lg font-semibold">Contato do organizador</h2>
            <p className="mt-1 text-sm text-app-ink-muted">Fale com o responsável pelo evento em caso de dúvidas.</p>
            <div className="mt-3 flex flex-wrap items-center gap-3"><a className="font-semibold text-app-brand-ink underline" href={`tel:+55${event.publicContactPhone}`}>{formatBrazilianPhone(event.publicContactPhone)}</a><button type="button" className="rounded-full border border-app-line px-3 py-2 text-sm font-medium" onClick={async () => { try { await navigator.clipboard.writeText(`+55${event.publicContactPhone}`); toast.success("Telefone copiado"); } catch { toast.error("Não foi possível copiar o telefone."); } }}>Copiar telefone</button></div>
          </section>
        )}
        {!previewMode && !dashboardMode && (
          <footer className="invitation-page__footer">
            Momentos especiais merecem convites especiais.
            <strong>ConvitePlus</strong>
          </footer>
        )}
      </div>

      {showEffect && (
        <ConfirmationEffect
          color={invitationDesign.colors.button}
          effect={selectedEffect}
          runKey={`${effectRun}-${success}`}
          scoped={previewMode}
        />
      )}
    </Container>
    </Dialog>
  );
}

function GoogleIcon() {
  return (
    <svg aria-hidden="true" className="size-5" viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.5 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.2 13.6 17.5 9.5 24 9.5Z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.1 5.4-4.5 7.1l7.3 5.7c4.3-4 6.9-9.9 6.9-17.3Z" />
      <path fill="#FBBC05" d="M10.4 28.7c-.6-1.4-.9-3-.9-4.7s.3-3.3.9-4.7l-7.8-6.1C.9 16.8 0 20.3 0 24s.9 7.2 2.6 10.8l7.8-6.1Z" />
      <path fill="#34A853" d="M24 48c6.2 0 11.4-2 15.2-5.3l-7.3-5.7c-2 1.4-4.6 2.2-7.9 2.2-6.5 0-11.8-4.1-13.6-9.8l-7.8 6.1C6.5 43.6 14.6 48 24 48Z" />
    </svg>
  );
}
