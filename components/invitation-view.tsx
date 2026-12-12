"use client";
import { PreserveInvitationTheme } from "@/components/ui/app-theme";
import { InvitationButton, InvitationSelect, InvitationTextarea } from "@/components/ui/invitation-controls";
import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { formatDateTime } from "@/lib/date-format";
import { toast } from "sonner";
import { saveInvitationResponse } from "@/features/guest/ui/invitation-response";
import { useResponseFeedback } from "@/features/guest/ui/use-response-feedback";
import {
  Check,
  Clock3,
  Info,
  ShieldCheck,
  X,
} from "lucide-react";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { PublicNavbar } from "@/components/public-navbar";
import { getCompanionNotice } from "@/lib/companion-policy";
import { organizerWhatsAppUrl } from "@/lib/phone";
import { OrganizerWhatsAppSupport } from "@/components/guest/organizer-whatsapp-support";
import type { CompanionPolicy } from "@/lib/event-management-types";
import { clearRsvpDraft, readRsvpDraft } from "@/lib/rsvp-draft";
import { CompanionCounters } from "@/components/guest/companion-counters";
import { ClosedInvitation } from "@/components/closed-invitation";
import { confirmationDeadlinePassed } from "@/lib/invitation-visibility";
import { InvitationOpening } from "@/components/invitation-opening";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { GuestGiftList, PreviewGiftList } from "@/components/gift-list";
import { InvitationAmbientBackground } from "@/components/invitation-ambient-background";
import { ConfirmationEffect } from "@/components/confirmation-effect";
import { DEFAULT_INVITATION_DESIGN, compatibleInvitationExperience, getInvitationTemplate, invitationReadableInk, INVITATION_FONT_OPTIONS, type InvitationDesign } from "@/lib/invitation-design";
import { PageSpinner } from "@/components/ui/page-spinner";
import { themedInvitationFonts } from "@/lib/themed-invitation-fonts";
import { invitationFontVariables } from "@/lib/invitation-fonts";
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
  deadlinePassed?: boolean;
  previewGifts?: { name: string; description: string; quantity: number; kind?: "physical" | "pix"; url?: string; image?: string; pixKey?: string; pixQr?: string; pixCopyPaste?: string; suggestedAmount?: number }[];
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
  | { id: string; invitationToken: string; loginReturnTo: string; dashboardMode?: boolean; dashboardReturnTo?: string; previewEvent?: never; effectRun?: never; viewportPreview?: never }
  | { previewEvent: InvitationViewEvent; id?: never; invitationToken?: never; loginReturnTo?: never; dashboardMode?: never; dashboardReturnTo?: never; effectRun?: number; viewportPreview?: boolean };

export function InvitationView({ id: routeId, invitationToken = "", loginReturnTo = "/", previewEvent, effectRun = 0, dashboardMode = false, dashboardReturnTo = "/convidado/convites", viewportPreview = false }: Props) {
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
  const [openedKey, setOpenedKey] = useState("");
  const [ambientPaused,setAmbientPaused]=useState(false);
  const [celebrationRun, setCelebrationRun] = useState(0);
  const [giftsOpen, setGiftsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const submittingRef = useRef(false);
  const { id: responseErrorId, errorRef: responseErrorRef, resultRef: responseResultRef, error: responseError, setError: setResponseError, saved: announceResponseSaved } = useResponseFeedback();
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
          const details = data as unknown as { event: InvitationViewEvent; response: { name: string; status: RSVPStatus | "pending"; companionCount: number; childCompanionCount?: number; answers?: Record<string, string> } | null };
          setLoadedInvite({ event: details.event, token: invitationToken });
          if (details.event.deadlinePassed || !details.response) return;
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
    if (previewMode || checkingGuestSession || loggedIn || !event || event.deadlinePassed || confirmationDeadlinePassed(event.rsvpDeadline) || !googleOAuthEnabled || !googleClientId) return;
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
            const result = await response.json() as { next?: string; name?: string; message?: string; code?: string };
            if (response.status === 403 && result.code === "account_suspended") { window.location.replace("/conta/suspensa?tipo=guest"); return; }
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
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 30_000);
    const deadline = event?.rsvpDeadline ? new Date(event.rsvpDeadline).getTime() : NaN;
    const until = deadline - Date.now();
    const exact = Number.isFinite(until) && until > 0 && until <= 2_147_483_647 ? window.setTimeout(tick, until) : undefined;
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(timer); if (exact !== undefined) window.clearTimeout(exact); window.removeEventListener("focus", tick); document.removeEventListener("visibilitychange", tick); };
  }, [previewMode, event?.rsvpDeadline]);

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

  const closed = !previewMode && Boolean(event?.deadlinePassed || (now > 0 && confirmationDeadlinePassed(event?.rsvpDeadline, now)));
  const companionNotice = event
    ? getCompanionNotice(event.companionPolicy, event.companionNotice)
    : null;

  async function submitResponse(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (previewMode || !event || closed || submittingRef.current) return;
    if (!status) {
      setResponseError("Escolha uma resposta antes de continuar.");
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
      setResponseError("Entre na sua conta antes de enviar uma resposta.");
      toast.error("Entre na sua conta antes de enviar uma resposta.");
      return;
    }

    setSaving(true);
    setResponseError("");
    try {
      await saveInvitationResponse(event._id, { name, status, companionCount: effectiveCompanionCount,
        childCompanionCount: Math.min(childCompanionCount, effectiveCompanionCount), invitationToken, answers });
      setSuccess(true);
      announceResponseSaved();
      if (status === "confirmed") setCelebrationRun(value => value + 1);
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
      setResponseError(submitError instanceof Error ? submitError.message : "Não foi possível enviar sua resposta. Tente novamente.");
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

  if (closed) return (
    <main className="app-scope min-h-dvh bg-app-canvas text-app-ink">
      {!dashboardMode && <PublicNavbar className="invitation-public-navbar" loginReturnTo={loginReturnTo} />}
      <div className={`mx-auto max-w-xl px-4 pb-12 ${dashboardMode ? "pt-10" : "pt-8"}`}>
        <ClosedInvitation eventName={event.eventName} />
      </div>
    </main>
  );

  const Container = previewMode ? "div" : "main";
  const invitationDesign = compatibleInvitationExperience(event.invitationDesign ?? DEFAULT_INVITATION_DESIGN);
  const illustratedChild = getInvitationTemplate(invitationDesign.template).theme === "Galinha Pintadinha";
  const selectedEffect = invitationDesign.effect;
  const showEffect = selectedEffect !== "none" && (previewMode ? effectRun > 0 : success && status === "confirmed" && celebrationRun > 0);
  const openingKey = `${id}-${invitationDesign.opening}`;
  const openingVisible = !(previewMode && effectRun > 0) && invitationDesign.opening !== "none" && openedKey !== openingKey;
  const canViewGifts = invitationDesign.giftsEnabled && !closed && (previewMode || Boolean(invitationToken) || dashboardMode);
  const giftColors = invitationDesign.colors;
  const hasSupport = !previewMode && Boolean(organizerWhatsAppUrl(event.publicContactPhone));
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
    <PreserveInvitationTheme><Dialog open={giftsOpen && canViewGifts} onOpenChange={setGiftsOpen}>
    <Container
      className={`app-scope invitation-view ${previewMode && !viewportPreview ? "invitation-view--preview relative isolate overflow-hidden" : dashboardMode ? "invitation-view--dashboard" : "invitation-view--public"} ${invitationFontVariables}${invitationDesign.backgroundMotion!=="none"?" cp-has-ambient":""}${ambientPaused?" cp-ambient-paused":""}${illustratedChild?" cp-invitation-pintadinha":""}${!previewMode?" cp-guest-motion":""}`}
      style={{ backgroundColor: invitationDesign.colors.background, color: invitationReadableInk(invitationDesign.colors.background) }}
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

      <InvitationAmbientBackground mode={invitationDesign.backgroundMotion} paused={ambientPaused}/>
      {previewMode&&invitationDesign.backgroundMotion!=="none"&&<div className="cp-ambient-control"><InvitationButton type="button" aria-pressed={ambientPaused} onClick={()=>setAmbientPaused(p=>!p)}>{ambientPaused?"Ativar animações":"Pausar animações"}</InvitationButton></div>}
      {dashboardMode && <div className="mx-auto max-w-7xl px-4 pt-4"><Link className="text-sm font-semibold text-app-brand-ink" href={dashboardReturnTo}>Voltar aos meus convites</Link></div>}
      {openingVisible && invitationDesign.opening !== "none" && <InvitationOpening key={openingKey} mode={invitationDesign.opening} colors={invitationDesign.colors} title={event.eventName} compact={(previewMode && !viewportPreview) || dashboardMode} onReveal={() => setOpenedKey(openingKey)} />}
      <div className={`invitation-page @container ${openedKey === openingKey ? "invite-revealed" : ""}`} hidden={openingVisible}>
        <div className="invitation-page__grid">
          <div className="invitation-page__editorial">
            <InvitationAppearance design={invitationDesign} event={event} previewMode={previewMode} showGiftAction={canViewGifts} />
          </div>

          <section
            aria-labelledby="invitation-rsvp-title"
            className={"invitation-rsvp-panel" + (illustratedChild ? " cp-rsvp-pintadinha" : "") + (invitationDesign.template === "boteco-brasileiro" ? " cp-rsvp-boteco "+themedInvitationFonts : invitationDesign.template === "noite-de-halloween" ? " cp-rsvp-halloween "+themedInvitationFonts : invitationDesign.template === "natal-encantado" ? " cp-rsvp-christmas" : "")}
            style={{
              "--rsvp-card": invitationDesign.colors.card,
              "--rsvp-text": invitationDesign.colors.text,
              "--rsvp-accent": invitationDesign.colors.button,
              "--rsvp-on-accent": invitationReadableInk(invitationDesign.colors.button),
              ...(invitationDesign.bodyFont !== "model" ? { fontFamily: INVITATION_FONT_OPTIONS[invitationDesign.bodyFont]?.family } : {}),
            } as React.CSSProperties}
          >
            {success ? (
              <div className="invitation-rsvp-panel__result" ref={responseResultRef} tabIndex={-1} role="status" aria-live="polite">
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
                {dashboardMode ? (!closed && event.allowRsvpChanges && <InvitationButton className="invitation-rsvp-panel__primary" type="button" onClick={() => setSuccess(false)}>Alterar minha resposta</InvitationButton>) : <Link className="invitation-rsvp-panel__primary" href="/convidado">Ir para minha área</Link>}
                {dashboardMode && (closed || !event.allowRsvpChanges) && <p>As alterações de resposta estão encerradas para este evento.</p>}
              </div>
            ) : !invitationToken && !previewMode && !dashboardMode ? (
              <div className="invitation-rsvp-panel__state">
                <Info aria-hidden="true" />
                <h2 id="invitation-rsvp-title">Este link não está completo</h2>
                <p>Peça ao organizador para compartilhar novamente o convite atualizado.</p>
                <Link className="invitation-rsvp-panel__link" href="/">Voltar para a página inicial</Link>
              </div>
            ) : (
              <>
                <div className="invitation-rsvp-panel__heading">
                  <h2 id="invitation-rsvp-title">{invitationDesign.template === "boteco-brasileiro" ? "Confirma aí, parceiro!" : invitationDesign.template === "noite-de-halloween" || invitationDesign.template === "natal-encantado" ? "Confirme sua presença" : "Podemos contar com você?"}</h2>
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
                <form className="invitation-rsvp-form" onSubmit={submitResponse} aria-busy={saving} aria-describedby={responseError ? responseErrorId : undefined}>
                  {responseError && <p id={responseErrorId} ref={responseErrorRef} role="alert" tabIndex={-1}>{responseError}</p>}
                  <fieldset>
                    <legend className="sr-only">Escolha sua resposta</legend>
                    <div className="invitation-response-options">
                      {responseOptions.map((option) => {
                        const selected = status === option.value;
                        const Icon = option.value === "confirmed" ? Check : option.value === "maybe" ? Clock3 : X;
                        return (
                          <InvitationButton
                            aria-pressed={selected}
                            className="invitation-response-option"
                            data-status={option.value}
                            data-selected={selected ? "true" : undefined}
                            key={option.value}
                            disabled={saving}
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
                          </InvitationButton>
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
                          <CompanionCounters total={companionCount} childCount={childCompanionCount} limit={event.maxCompanionsPerGuest} disabled={saving} onChange={(total, kids) => { setCompanionCount(total); setChildCompanionCount(kids); setWillBringCompanion(total > 0); }} />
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
                        <InvitationSelect
                          disabled={saving}
                          required={question.required}
                          value={answers[question.id] ?? ""}
                          onChange={(change) => setAnswers((current) => ({ ...current, [question.id]: change.target.value }))}
                        >
                          <option value="">Selecione</option>
                          {question.options.map((option) => <option key={option} value={option}>{option}</option>)}
                        </InvitationSelect>
                      ) : (
                        <InvitationTextarea
                          disabled={saving}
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
                   <InvitationButton
                     className="invitation-rsvp-panel__primary"
                     disabled={saving || checkingGuestSession || !status}
                     type="submit"
                   >
                     {saving ? "Enviando..." : "Enviar minha resposta"}
                   </InvitationButton>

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

        {previewMode&&invitationDesign.opening==="christmas-star"&&!openingVisible&&<div className="cp-xmas-replay"><InvitationButton type="button" onClick={()=>{setOpenedKey("");window.scrollTo({top:0,behavior:"auto"});}}>↻ Ver a abertura de novo</InvitationButton></div>}
        {!previewMode && !dashboardMode && (
          <footer className={`invitation-page__footer${hasSupport ? " invitation-page__footer--support" : ""}`}>
            <p>Momentos especiais merecem convites especiais.</p>
            <BrandLogo width={120} height={40} className="mx-auto h-10 w-28" />
          </footer>
        )}
      </div>

      {hasSupport && (
        <>
          {dashboardMode && !openingVisible && <div aria-hidden="true" className="h-24 print:hidden" />}
          <OrganizerWhatsAppSupport phone={event.publicContactPhone} dashboardMode={dashboardMode} eventName={event.eventName} guestName={loggedIn && !checkingGuestSession ? name : undefined} />
        </>
      )}
      {showEffect && !openingVisible && (
        <ConfirmationEffect
          color={invitationDesign.colors.button}
          effect={selectedEffect}
          fireworksColor={invitationDesign.fireworksColor}
          runKey={`${effectRun}-${celebrationRun}`}
          scoped={previewMode && !viewportPreview}
        />
      )}
    </Container>
    </Dialog></PreserveInvitationTheme>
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
