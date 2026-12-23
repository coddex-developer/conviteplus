"use client";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import styles from "./invitation-promo.module.css";
import Image from "next/image";
import { pastedInvitation } from "@/features/guest/ui/pasted-invitation";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays, MapPin, Link2, ChevronDown, LogOut, Trash2,
  ChevronRight,
  Clock, SlidersHorizontal, Play, Pause,
  Mail,
  Ticket,
  CircleCheck,
  Search,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { confirmationDeadlinePassed } from "@/lib/invitation-visibility";
import { formatEventDate } from "@/lib/date-format";
import { EventCore, GuestStatus } from "@/lib/event-management-types";
import type { GuestAccount } from "@/components/guest/guest-account-settings-dialog";
import { useGuestSettings } from "@/components/guest/contexts/GuestSettingsContext";
import { PageSpinner } from "@/components/ui/page-spinner";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { DashboardWelcome, DashboardMetric } from "@/components/dashboard/dashboard-welcome";
import { activeGuestInvitation, guestEventFilter, guestEventMatches, guestEventTime, guestListHref, needsGuestResponse, sortGuestEvents } from "@/features/guest/ui/guest-presentation";

type GuestResponse = {
  _id: string;
  eventId: string;
  name: string;
  status: GuestStatus;
  historyOnly?: boolean;
  companionCount: number;
    childCompanionCount?: number;
  event: EventCore & { image: string; deadlinePassed?: boolean; expired?: boolean };
};

export type ParticipationRequest = {
  _id: string;
  eventId: string;
  status: "pending" | "approved" | "rejected";
  updatedAt: string;
  event: { eventName: string; published: boolean; closed?: boolean };
};

export type GuestDashboardData = {
  account: GuestAccount;
  googleOAuthEnabled: boolean;
  responses: GuestResponse[];
  requests: ParticipationRequest[];
  nextCursor?: string | null;
};

const responseLabels: Record<GuestStatus, string> = {
  pending: "Pendente",
  confirmed: "Vou",
  maybe: "Talvez",
  declined: "Não vou",
};

const requestLabels: Record<ParticipationRequest["status"], string> = {
  pending: "Aguardando aprovação do organizador",
  approved: "Pedido aprovado — evento na sua lista",
  rejected: "Pedido não aprovado",
};

const badge = {
  confirmed: "bg-app-success-soft text-app-success-ink",
  pending: "bg-app-warning-soft text-app-warning-ink",
  maybe: "bg-app-brand-soft text-app-brand-ink",
  declined: "bg-app-danger-soft text-app-danger-ink",
};

function FilterDate({ name, label, initial }: { name: string; label: string; initial: string }) {
  const [value, setValue] = useState(initial);
  return <label className="block min-w-0 space-y-1.5">
    <span>{label}</span>
    <span className="relative flex min-h-11 min-w-0 items-center gap-1.5 overflow-hidden rounded-xl border border-app-line bg-app-surface-muted px-2 text-xs focus-within:ring-2 focus-within:ring-app-brand">
      <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-app-brand-ink" />
      <span aria-hidden="true" className="truncate tabular-nums">{value ? value.split("-").reverse().join("/") : "Sem limite"}</span>
      <input type="date" name={name} aria-label={label} value={value} onChange={event => setValue(event.currentTarget.value)}
        onClick={event => {
          const input = event.currentTarget;
          if (input.showPicker) {
            try { input.showPicker(); event.preventDefault(); } catch { /* Native activation remains available. */ }
          }
        }}
        style={{ position: "absolute", inset: 0, width: "100%", minWidth: 0, maxWidth: "100%", height: "100%", padding: 0, opacity: 0, cursor: "pointer", fontSize: 16 }} />
    </span>
  </label>;
}

const filterSelect = "w-full min-w-0 !rounded-xl !border-app-line !bg-app-surface-muted !text-sm !font-medium focus-visible:ring-2 [&>span:first-child]:truncate [&>span:last-child]:text-app-brand-ink";

function InvitationCard({ row, href, now, remove }: { row: GuestResponse; href: string; now: number; remove?: () => void }) {
  const event = row.event;
  const hidden = event.deadlinePassed || confirmationDeadlinePassed(event.rsvpDeadline, now);
  const past = guestEventTime(event) < now;
  const locked = row.status !== "pending" && event.allowRsvpChanges === false;
  const image = !hidden && event.image || "/images/dashboard/envelope.webp";
  const className = "flex min-w-0 flex-1 items-center gap-3 p-3";
  const content = <>
    <span aria-hidden="true" className="size-14 shrink-0 rounded-xl bg-app-surface-muted bg-cover bg-center min-[375px]:size-[72px]" style={{ backgroundImage: `url("${image}")` }} />
    <span className="min-w-0 flex-1 space-y-1">
      <strong className="block break-words font-heading text-sm font-semibold sm:text-base">{event.eventName}</strong>
      {!hidden && <span className="flex flex-wrap items-center gap-1 text-xs text-app-ink-muted"><CalendarDays aria-hidden="true" className="size-3.5" />{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}</span>}
      <span className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-semibold ${past ? "bg-app-surface-muted text-app-ink-muted" : badge[row.status]}`}>{responseLabels[row.status]}</span>
        
        {!hidden && <span className="break-words text-app-ink-muted">{[event.city, event.state].filter(Boolean).join(", ")}</span>}
        {needsGuestResponse(row, now) && <span className="font-semibold text-app-brand-ink">Responder</span>}
      </span>
      {(hidden || past || locked) && <span className="block text-xs text-app-ink-muted">{event.expired ? "Convite expirado" : past ? "Evento encerrado" : hidden ? "Prazo de resposta encerrado" : "Não é possível alterar a resposta."}</span>}
    </span>
  </>;
  return <div className="flex min-w-0 items-center rounded-2xl border border-app-line bg-app-surface shadow-sm transition-colors hover:border-app-brand">
    {hidden ? <div className={className}>{content}</div> : <Link href={href} className={className}>{content}<ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-brand-ink" /></Link>}
    {remove && <button type="button" onClick={remove} aria-label={"Remover convite de " + event.eventName} title="Remover convite" className="mr-1 grid size-11 shrink-0 place-items-center rounded-xl text-app-ink-muted hover:bg-app-danger-soft hover:text-app-danger-ink">
      {row.historyOnly ? <Trash2 size={17} aria-hidden="true" /> : <LogOut size={17} aria-hidden="true" />}
    </button>}
  </div>;
}

function InvitationPromo() {
  const ref = useRef<HTMLAnchorElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!ref.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <Link ref={ref} prefetch={false} href={"/entrar?next=" + encodeURIComponent("/organizador/eventos/novo?modalidade=convite")} className={styles.promo} data-visible={visible}>
    <span aria-hidden="true" className={styles.art}><svg viewBox="0 0 180 180" width="100%" height="100%" aria-hidden="true">
      <defs>
        <radialGradient id="coral" cx=".32" cy=".25" r=".77"><stop stopColor="#ffdfb8"/><stop offset=".45" stopColor="#ff8565"/><stop offset="1" stopColor="#c83a43"/></radialGradient>
        <radialGradient id="gold" cx=".32" cy=".25" r=".8"><stop stopColor="#fffce2"/><stop offset=".5" stopColor="#ffda79"/><stop offset="1" stopColor="#ea883c"/></radialGradient>
      </defs>
      <g fill="none" stroke="#fff0be" strokeWidth="1.6"><path d="M44 106Q86 135 89 167M132 103Q100 125 89 167M91 76Q77 116 89 167"/></g>
      <g transform="rotate(19 130 76)"><ellipse cx="130" cy="76" rx="31" ry="40" fill="url(#gold)"/><path fill="#ef9845" d="M130 114l-5 7h10z"/></g>
      <g transform="rotate(-19 46 79)"><ellipse cx="46" cy="79" rx="32" ry="41" fill="url(#coral)"/><path fill="#e9554b" d="M46 118l-5 7h10z"/></g>
      <ellipse cx="88" cy="49" rx="35" ry="44" fill="url(#gold)"/>
      <path d="M66 38Q70 23 81 21M24 70Q24 58 34 55" fill="none" stroke="white" strokeLinecap="round" strokeWidth="6" opacity=".68"/>
      <path fill="#fff3c5" d="M21 4l3 11 10 3-10 3-3 11-3-11-10-3 10-3zm122 118 3 10 10 3-10 3-3 10-3-10-10-3 10-3z"/>
      <path fill="#ff9974" d="M90 155q-29-20-24 0 3 8 24 3 26 8 23-6-4-11-23 3"/>
    </svg></span>
    <span className="relative block max-w-[68%] space-y-2">
      <strong className="block font-heading text-lg leading-tight sm:text-xl">Sua vez de celebrar!</strong>
      <span className="block text-sm">Crie um convite digital para a sua festa.</span>
      <span className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#ffda85] px-3 text-sm font-semibold text-[#093d39]">Criar meu convite <ChevronRight aria-hidden="true" className="size-4" /></span>
    </span>
  </Link>;
}


function EmptyAgenda() {
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  return <section aria-labelledby="agenda-title" className="overflow-hidden rounded-3xl border border-app-line bg-app-surface p-4 text-center shadow-sm sm:p-6">
    <div aria-hidden="true" className="relative mx-auto grid h-24 w-44 place-items-center">
      <span className="absolute inset-3 rounded-full bg-app-brand-soft blur-xl" />
      <svg viewBox="0 0 160 100" width="152" height="95" className={styles.agendaArt}>
        <defs>
          <linearGradient id="agenda-top" x2="1" y2=".5"><stop stopColor="#a58aff" /><stop offset="1" stopColor="#5360de" /></linearGradient>
        </defs>
        <ellipse cx="80" cy="88" rx="42" ry="5" fill="#5945ad" opacity=".13" />
        <g transform="rotate(-7 80 52)">
          <rect x="42" y="21" width="76" height="66" rx="12" fill="#aaaaf0" />
          <rect x="42" y="17" width="76" height="65" rx="12" fill="#fff" stroke="#cecafa" />
          <path d="M42 39V29Q42 17 54 17H106Q118 17 118 29V39Z" fill="url(#agenda-top)" />
          <path d="M60 12V26M100 12V26" stroke="#373294" strokeWidth="7" strokeLinecap="round" />
          <path d="M80 73C74 67 59 58 67 49Q73 43 80 51Q87 43 93 49C101 58 86 68 80 73" fill="#fb6587" />
        </g>
        <path fill="#ffbc48" d="M26 24l3 10 9 3-9 3-3 10-3-10-9-3 9-3zm106 29 3 9 8 3-8 3-3 9-3-9-8-3 8-3z" />
        <circle cx="130" cy="27" r="4" fill="#fc88a3" /><circle cx="29" cy="71" r="3" fill="#9080ee" />
      </svg>
    </div>
    <h2 id="agenda-title" className="mt-2 font-heading text-lg font-semibold">Sua agenda está livre!</h2>
    <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-app-ink-muted">Quando você confirmar presença, seus próximos eventos aparecerão aqui.</p>
    <button type="button" aria-expanded={expanded} aria-controls="agenda-link" onClick={() => setExpanded(!expanded)}
      className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-app-brand-ink hover:bg-app-brand-soft">
      <Link2 aria-hidden="true" size={17} />Recebeu um convite?
      <ChevronDown aria-hidden="true" size={16} className={expanded ? "rotate-180 motion-safe:transition-transform" : "motion-safe:transition-transform"} />
    </button>
    <div id="agenda-link" inert={!expanded} aria-hidden={!expanded} className="grid motion-safe:transition-[grid-template-rows] motion-safe:duration-300" style={{ gridTemplateRows: expanded ? "1fr" : "0fr" }}>
      <div className="min-h-0 overflow-hidden">
        <form className="mx-auto mt-2 max-w-lg space-y-3 border-t border-app-line px-1 pt-4 pb-1 text-left" onSubmit={event => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("invitation") ?? "");
          const path = pastedInvitation(value, window.location.origin);
          if (!path) {
            setError("Cole um único link completo de convite do ConvitePlus. Você também pode colar a mensagem recebida.");
            return;
          }
          router.push(path);
        }}>
          <label htmlFor="agenda-address" className="block text-sm font-semibold">Link ou mensagem do convite</label>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <textarea id="agenda-address" name="invitation" rows={2} maxLength={4096} autoComplete="off" spellCheck={false} autoCapitalize="none"
              placeholder="Cole aqui o que você recebeu" aria-invalid={!!error} aria-describedby={error ? "agenda-error" : undefined}
              onChange={() => setError("")} className="min-w-0 flex-1 resize-none rounded-xl border border-app-line bg-app-surface p-3 text-base focus-visible:outline-app-brand" />
            <button type="submit" className="min-h-11 rounded-xl bg-app-brand px-4 text-sm font-semibold text-app-brand-fg">Abrir convite</button>
          </div>
          {error && <p role="alert" id="agenda-error" className="text-sm text-app-danger-ink">{error}</p>}
          <ol className="list-decimal space-y-1 pl-5 text-sm leading-5 text-app-ink-muted marker:font-semibold">
            <li>Cole o link acima ou abra a mensagem original.</li>
            <li>Se precisar entrar, use o e-mail desta conta.</li>
            <li>Responda ao convite para acompanhar o evento.</li>
          </ol>
        </form>
      </div>
    </div>
  </section>;
}

function GuestHighlights({ name }: { name?: string | null }) {
  const [promo, setPromo] = useState(false);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [background, setBackground] = useState(false);
  const start = useRef<number | null>(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPaused(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const sync = () => setBackground(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
  function select(value: boolean) {
    setPromo(value);
    setPaused(true);
  }
  return <section aria-label="Destaques" aria-roledescription="carrossel" className="min-w-0">
    <div className={styles.track} data-promo={promo}
      onFocusCapture={() => setPaused(true)}
      onPointerEnter={e => { if (e.pointerType === "mouse") setHover(true); }}
      onPointerLeave={() => setHover(false)}
      onTouchStart={e => { start.current = e.touches[0].clientX; }}
      onTouchEnd={e => {
        if (start.current !== null && Math.abs(e.changedTouches[0].clientX - start.current) > 45) select(!promo);
        start.current = null;
      }}>
      <div inert={promo}><DashboardWelcome role="guest" name={name} /></div>
      <div inert={!promo}><InvitationPromo /></div>
    </div>
    <div className="flex items-center justify-center text-app-brand-ink">
      {["Boas-vindas", "Criar convite"].map((label, i) => <button key={label} type="button" className="grid h-10 w-12 place-items-center" aria-label={label} aria-pressed={promo === Boolean(i)} onClick={() => select(Boolean(i))}>
        {promo === Boolean(i) ? (
          <span aria-hidden="true" className="block h-2 w-10 overflow-hidden rounded-full bg-app-brand-soft">
            <span className={styles.progress}
              style={{ animationPlayState: paused || hover || background ? "paused" : "running" }}
              onAnimationEnd={() => setPromo(value => !value)} />
          </span>
        ) : <span aria-hidden="true" className="size-2 rounded-full bg-app-ink-muted opacity-50" />}
      </button>)}
      <button type="button" className="grid size-9 place-items-center" aria-label={paused ? "Retomar carrossel" : "Pausar carrossel"} onClick={() => setPaused(!paused)}>{paused ? <Play size={15} /> : <Pause size={15} />}</button>
    </div>
  </section>;
}

export function GuestDashboardClient({ view = "overview", ticketingEnabled = false }: { view?: "overview" | "events"; ticketingEnabled?: boolean } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { account } = useGuestSettings();
  const [now, setNow] = useState(0);
  const [data, setData] = useState<GuestDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedCount, setLoadedCount] = useState(0);
  const dashboardRequest = useRef<AbortController | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancellingRequestId, setCancellingRequestId] = useState("");
  const searchQuery = (searchParams.get("q") ?? "").slice(0, 100);
  const selectedFilter = guestEventFilter(searchParams.get("status"));
  const [resetKey, setResetKey] = useState(0);
  const responseFilter = selectedFilter === "pending" || selectedFilter === "confirmed" ? selectedFilter : "all";
  const range = searchParams.get("period") ?? selectedFilter;
  const period = range === "upcoming" || range === "past" ? range : "all";

  const loadDashboard = useCallback(async () => {
    dashboardRequest.current?.abort();
    const controller = new AbortController();
    dashboardRequest.current = controller;
    setLoadedCount(0);
    const responses = new Map<string, GuestResponse>();
    const requests = new Map<string, ParticipationRequest>();
    const seen = new Set<string>();
    let cursor: string | null = null;
    try {
      do {
        const response = await fetch("/api/guest/dashboard" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""), {
          cache: "no-store", signal: controller.signal,
        });
        const result = (await response.json()) as GuestDashboardData | { message?: string };
        if (response.status === 401) {
          router.replace("/convidado/entrar");
          return;
        }
        if (!response.ok || !("account" in result)) {
          throw new Error(!("account" in result) && result.message ? result.message : "Não foi possível carregar sua área.");
        }
        if (controller.signal.aborted) return;
        for (const item of result.responses) responses.set(item._id, item);
        for (const item of result.requests) requests.set(item._id, item);
        setLoadedCount(responses.size + requests.size);
        cursor = result.nextCursor ?? null;
        if (cursor !== null && (typeof cursor !== "string" || !cursor || seen.has(cursor))) {
          throw new Error("Não foi possível carregar o restante dos convites. Tente novamente.");
        }
        if (cursor) seen.add(cursor);
        else setData({ ...result, responses: [...responses.values()], requests: [...requests.values()], nextCursor: null });
      } while (cursor);
      setNow(Date.now());
    } catch (error) {
      if (!controller.signal.aborted) throw error;
    } finally {
      if (dashboardRequest.current === controller) dashboardRequest.current = null;
    }
  }, [router]);

  useEffect(() => () => dashboardRequest.current?.abort(), []);

  const refreshDashboard = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await loadDashboard();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, [loadDashboard]);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshDashboard(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshDashboard]);

  const dialog = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<GuestResponse | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState("");

  async function removeInvitation() {
    if (!target || leaving) return;
    setLeaving(true);
    setLeaveError("");
    try {
      const params = new URLSearchParams({ response: target._id, mode: target.historyOnly ? "hide" : "leave" });
      const response = await fetch(`/api/guest/events/${target.eventId}?${params}`, { method: "DELETE" });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message || "Não foi possível remover o convite.");
      setData(previous => previous && ({
        ...previous,
        responses: previous.responses.filter(row => row._id !== target._id),
        requests: previous.requests.filter(row => row.eventId !== target.eventId),
      }));
      dialog.current?.close();
      toast.success(result.message || "Convite removido.");
      router.refresh();
    } catch (error) {
      setLeaveError(error instanceof Error ? error.message : "Tente novamente.");
    } finally {
      setLeaving(false);
    }
  }

  async function cancelParticipationRequest(request: ParticipationRequest) {
    setCancellingRequestId(request._id);
    try {
      const response = await fetch(
        `/api/guest/events/${request.eventId}/request`,
        { method: "DELETE" },
      );
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(
          result.message ?? "Não foi possível cancelar o pedido.",
        );
      }
      toast.success("Pedido cancelado", { description: result.message });
      void loadDashboard().catch((error: unknown) => {
        toast.error("Pedido cancelado, mas a lista não foi atualizada", {
          description:
            error instanceof Error ? error.message : "Atualize a página.",
        });
      });
    } catch (error) {
      toast.error("Não foi possível cancelar o pedido", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setCancellingRequestId("");
    }
  }

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(interval); window.removeEventListener("focus", tick); };
  }, []);

  const [expanded, setExpanded] = useState(false);
  const city = searchParams.get("city") ?? "";
  const from = searchParams.get("from") ?? "";
  const until = searchParams.get("until") ?? "";
  const answer = searchParams.get("answer") ?? "";
  const alphabetical = searchParams.get("order") === "name";
  const cities = useMemo(() => {
    if (view !== "events" || !data) return [];
    const names = new Map<string, string>();
    for (const { event } of data.responses) {
      const name = event.city?.trim();
      if (name && !event.deadlinePassed && !confirmationDeadlinePassed(event.rsvpDeadline, now)) names.set(name.toLocaleLowerCase("pt-BR"), name);
    }
    return [...names.values()].sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [data, view, now]);
  const visible = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("pt-BR");
    if (!data) return [];
    if (view === "overview") return sortGuestEvents(data.responses.filter(row => activeGuestInvitation(row, now)), now);
    const rows = sortGuestEvents(data.responses, now).filter((item) =>
      (!answer || item.status === answer) &&
      (!city || (!item.event.deadlinePassed && !confirmationDeadlinePassed(item.event.rsvpDeadline, now) && (item.event.city ?? "").trim().toLocaleLowerCase("pt-BR") === city.toLocaleLowerCase("pt-BR"))) &&
      (!from || item.event.dateOfEvent >= from) && (!until || item.event.dateOfEvent <= until) &&
      guestEventMatches(item, responseFilter, now) && guestEventMatches(item, period, now) && (item.event.deadlinePassed || confirmationDeadlinePassed(item.event.rsvpDeadline, now) ? [item.event.eventName] : [
        item.event.eventName,
        item.event.addressOfEvent,
        item.event.city,
        item.event.state,
        formatEventDate(item.event.dateOfEvent),
      ])
        .join(" ")
        .toLocaleLowerCase("pt-BR")
        .includes(query),
    );
    return alphabetical ? rows.sort((a, b) => a.event.eventName.localeCompare(b.event.eventName, "pt-BR")) : rows;
  }, [view, data, searchQuery, responseFilter, period, now, answer, city, from, until, alphabetical]);

  if (loading) {
    return <PageSpinner label={loadedCount ? `Carregando seus convites: ${loadedCount} encontrados` : "Carregando painel do convidado"} />;
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12 text-center">
        {!loadError && <PageSpinner mode="section" label="Verificando sessão" />}
        {loadError && <p role="alert">{loadError}</p>}
        {loadError && (
          <ControlButton className="mt-4 rounded-xl border px-4 py-2" onClick={() => void refreshDashboard()} type="button">
            Tentar novamente
          </ControlButton>
        )}
      </main>
    );
  }

  const googleError = searchParams.get("googleError");
  const googleErrorMessage =
    googleError === "verify_email"
      ? "Confirme este endereço por código de e-mail antes de vincular o Google."
      : googleError === "already_linked"
      ? "Esta conta Google já está vinculada a outra conta de convidado."
      : googleError === "email_in_use"
        ? "O e-mail Google já está associado a outra conta."
        : googleError === "session"
          ? "Sua sessão expirou. Abra novamente seu convite para vincular o Google."
          : googleError === "exchange"
            ? "O Google recusou a autenticação. Tente novamente ou entre com um código de e-mail."
            : googleError === "configuration"
              ? "O acesso com Google está indisponível. Tente novamente ou entre com um código de e-mail."
              : googleError === "identity"
                ? "O Google não confirmou sua identidade. Tente novamente ou entre com um código por e-mail."
                : googleError === "cancelled"
                  ? "O vínculo com Google foi cancelado."
                  : googleError === "state"
                    ? "A tentativa expirou ou não é mais válida. Inicie o vínculo com Google novamente."
                    : googleError === "server"
                      ? "Ocorreu um erro ao vincular sua conta. Tente novamente em alguns instantes."
                      : googleError
                        ? "Não foi possível vincular o Google. Tente novamente."
                        : "";
  const ordered = view === "overview" ? visible : [];
  const pending = ordered.filter(row => needsGuestResponse(row, now));
  const upcoming = ordered.filter(row => row.status !== "declined" && !needsGuestResponse(row, now) && guestEventTime(row.event) >= now);
  const requests = view === "overview" ? data.requests.filter(row => !row.event.closed) : data.requests;
  const currentList = view === "overview" ? "/convidado/convites" : guestListHref(searchQuery, selectedFilter, new URLSearchParams(searchParams.toString()));
  const detailHref = (id: string) => `/convidado/convites/${id}?${new URLSearchParams({ returnTo: currentList })}`;
  const cards = (rows: GuestResponse[]) => <div className="grid gap-3 lg:grid-cols-2">
    {rows.map(row => <InvitationCard key={row._id} row={row} now={now} href={detailHref(row.eventId)} remove={view === "events" ? () => { setTarget(row); setLeaveError(""); dialog.current?.showModal(); } : undefined} />)}
  </div>;
  const group = (title: string, rows: GuestResponse[], status: "pending" | "upcoming" | "past") =>
    rows.length > 0 && <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-semibold">{title}</h2>
        <Link href={"/convidado/convites?status=" + status} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Ver todos</Link>
      </div>
      {cards(rows.slice(0, 3))}
    </section>;
  const active = [city, from, until, answer, alphabetical, responseFilter !== "all", period !== "all"].filter(Boolean).length;

  return <AppPage className="space-y-5 pt-2 pb-12 sm:space-y-7" data-guest-journey={view}>
    {view === "overview" ? <>
      <GuestHighlights name={account.name} />
      <section aria-label="Seus convites e ingressos" className="grid grid-cols-2 gap-3">
        <DashboardMetric label="Meus convites" value={ordered.length} href="/convidado/convites" icon={Mail} tone="lilac" />
        {ticketingEnabled ? <DashboardMetric label="Meus ingressos" value={<span className="text-sm sm:text-base">Abrir carteira</span>} href="/convidado/ingressos" icon={Ticket} tone="green" /> : <DashboardMetric label="Presença confirmada" value={ordered.filter(item => item.status === "confirmed").length} href="/convidado/convites?status=confirmed" icon={CircleCheck} tone="green" />}
      </section>
    </> : <PageHeader title="Meus convites" description={data.responses.length ? "Consulte seus eventos e respostas." : undefined} />}
    {googleErrorMessage && <p className="rounded-xl border border-app-warning bg-app-warning-soft p-4 text-sm text-app-warning-ink" role="alert">{googleErrorMessage}</p>}

    {view === "overview" ? <>
      {group("Respostas pendentes", pending, "pending")}
      {group("Próximos eventos", upcoming, "upcoming")}
      {!pending.length && !upcoming.length && <EmptyAgenda />}


    </> : data.responses.length === 0 ? (
      <section id="my-events" aria-labelledby="empty-invitations" className="overflow-hidden rounded-3xl border border-app-line bg-app-surface text-center shadow-sm">
        <div aria-hidden="true" className="relative grid h-32 place-items-center overflow-hidden bg-linear-to-br from-app-brand-soft to-app-accent-soft">
          <span className="absolute h-24 w-56 rounded-full bg-white/50 blur-xl" />
          <Image unoptimized src="/images/dashboard/guest-invitation.svg" alt="" width={240} height={128} className="relative h-full w-auto max-w-full object-contain" />
        </div>
        <div className="space-y-3 p-5 sm:p-7">
          <h2 id="empty-invitations" className="font-heading text-lg font-semibold">Você ainda não participa de nenhum evento</h2>
          <p className="mx-auto max-w-sm text-sm leading-6 text-app-ink-muted">Quando receber um convite, abra o link e responda com o e-mail desta conta. O evento aparecerá aqui.</p>
          <Link href="/convidado/ajuda" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-app-brand px-4 text-sm font-semibold text-app-brand-fg">Como acessar um convite <ChevronRight aria-hidden="true" size={16} /></Link>
        </div>
      </section>
    ) : <section aria-label="Seus eventos" className="space-y-3" id="my-events">
      <form key={currentList + ":" + resetKey} className="space-y-2" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const params = new URLSearchParams();
        values.forEach((value, key) => params.set(key, String(value)));
        const status = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-status") ?? params.get("status");
        if (status === "maybe" || status === "declined") params.set("answer", status);
        if (params.get("from") && params.get("until") && params.get("from")! > params.get("until")!) {
          toast.error("A data inicial deve vir antes da data final.");
          return;
        }
        setExpanded(false);
        router.replace(guestListHref(params.get("q") ?? "", guestEventFilter(status), params), { scroll: false });
      }}>
        <button type="submit" hidden>Buscar</button>
        <div data-guest-tabs className="grid grid-cols-3 rounded-xl border border-app-line bg-app-surface p-1">
          {([["all", "Todos", Mail], ["pending", "Pendentes", Clock], ["confirmed", "Confirmados", CircleCheck]] as const).map(([key, label, Icon]) =>
            <button type="submit" data-status={key} key={key} aria-pressed={responseFilter === key && !answer} className="flex min-h-11 flex-col items-center justify-center rounded-lg text-xs font-semibold text-app-ink-muted aria-pressed:bg-app-brand aria-pressed:text-app-brand-fg"><Icon aria-hidden="true" className="size-4" />{label}</button>)}
        </div>
        <div className="flex gap-2">
          <label className="min-w-0 flex-1"><span className="sr-only">Buscar convite</span><ControlInput name="q" defaultValue={searchQuery} maxLength={100} type="search" enterKeyHint="search" placeholder="Buscar convite…" className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3" /></label>
          <button type="submit" aria-label="Pesquisar" className="grid size-11 place-items-center rounded-xl border border-app-line bg-app-surface"><Search className="size-4" /></button>
          <button type="button" aria-expanded={expanded} aria-controls="guest-options" onClick={() => setExpanded(!expanded)} className="flex min-h-11 items-center gap-1 rounded-xl border border-app-line bg-app-surface px-3 text-sm font-semibold"><SlidersHorizontal aria-hidden="true" className="size-4" />Filtros{active > 0 && ` (${active})`}</button>
        </div>
        <div id="guest-options" hidden={!expanded}>
          <div className="space-y-3 rounded-2xl border border-app-line bg-app-surface p-3 text-sm shadow-sm sm:p-4">
            <p className="text-sm text-app-ink-muted">Todos os filtros são opcionais. Você pode escolher só um.</p>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="guest-answer" className="font-medium">Minha resposta</label>
                <ControlSelect id="guest-answer" name="status" defaultValue={answer || responseFilter} className={filterSelect}>
                  <option value="all">Todas as respostas</option>
                  <option value="pending">Pendentes</option>
                  <option value="confirmed">Vou</option>
                  <option value="maybe">Talvez</option>
                  <option value="declined">Não vou</option>
                </ControlSelect>
              </div>
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="guest-period" className="font-medium">Eventos</label>
                <ControlSelect id="guest-period" name="period" defaultValue={period} className={filterSelect}>
                  <option value="all">Todos os períodos</option>
                  <option value="upcoming">Próximos eventos</option>
                  <option value="past">Anteriores e expirados</option>
                </ControlSelect>
              </div>
              {(cities.length > 0 || city) && <div className="min-w-0 space-y-1.5">
                <label htmlFor="guest-city" className="flex items-center gap-1 font-medium"><MapPin className="size-4 text-app-brand-ink" aria-hidden="true" />Cidade</label>
                <ControlSelect id="guest-city" name="city" defaultValue={city} className={filterSelect}>
                  <option value="">Todas as cidades</option>
                  {cities.map(value => <option key={value} value={value}>{value}</option>)}
                  {city && !cities.includes(city) && <option value={city}>Cidade indisponível</option>}
                </ControlSelect>
              </div>}
              <div className="grid min-w-0 grid-cols-2 gap-2">
                <FilterDate name="from" label="De" initial={from} />
                <FilterDate name="until" label="Até" initial={until} />
              </div>
              <div className="min-w-0 space-y-1.5">
                <label htmlFor="guest-order" className="font-medium">Ordenar por</label>
                <ControlSelect id="guest-order" name="order" defaultValue={alphabetical ? "name" : ""} className={filterSelect}>
                  <option value="">Data do evento</option>
                  <option value="name">Nome de A a Z</option>
                </ControlSelect>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-app-line pt-3">
              <button type="button" onClick={() => { setResetKey(key => key + 1); router.replace("/convidado/convites", { scroll: false }); }} className="min-h-11 rounded-xl px-3 font-semibold text-app-brand-ink">Limpar</button>
              <button type="submit" className="min-h-11 flex-1 rounded-xl bg-app-brand px-3 font-semibold text-app-brand-fg">Aplicar filtros</button>
            </div>
          </div>
        </div>
      </form>
      <div className="flex items-center justify-between text-xs text-app-ink-muted">
        <span role="status">{visible.length} {visible.length === 1 ? "convite encontrado" : "convites encontrados"}</span>
        {!expanded && (active > 0 || searchQuery) && <Link href="/convidado/convites" className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink">Limpar filtros</Link>}
      </div>
      {visible.length ? cards(visible) : <AppSurface className="p-5">Nenhum convite nesta seleção. Tente mudar os filtros.</AppSurface>}

    </section>}

    {view === "events" && <dialog ref={dialog} aria-labelledby="remove-invitation-title" aria-describedby="remove-invitation-info"
      onCancel={event => { if (leaving) event.preventDefault(); }} onClose={() => setTarget(null)}
      className="fixed inset-0 m-auto w-[min(92vw,26rem)] rounded-3xl border border-app-line bg-app-surface p-5 text-app-ink shadow-xl backdrop:bg-black/45">
      <h2 id="remove-invitation-title" className="font-heading text-lg font-semibold">{target?.historyOnly ? "Remover da lista?" : "Sair do evento?"}</h2>
      <p className="mt-2 break-words font-semibold">{target?.event.eventName}</p>
      <p id="remove-invitation-info" className="mt-2 text-sm leading-6 text-app-ink-muted">{target?.historyOnly
        ? "O convite sai da sua lista. O registro de presença será preservado."
        : "Você e seus acompanhantes sairão da lista de convidados. Suas reservas de presentes serão liberadas. Para voltar, talvez seja necessário um novo convite."}</p>
      <p className="mt-2 text-sm text-app-ink-muted">O evento e seus ingressos não serão alterados.</p>
      {leaveError && <p role="alert" className="mt-3 text-sm text-app-danger-ink">{leaveError}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="min-h-11 rounded-xl border border-app-line px-4 text-sm font-semibold" disabled={leaving} onClick={() => dialog.current?.close()}>Cancelar</button>
        <button type="button" className="min-h-11 rounded-xl bg-[#ad293d] px-4 text-sm font-semibold text-white" disabled={leaving || !target} onClick={() => void removeInvitation()}>{leaving ? "Removendo…" : target?.historyOnly ? "Remover da lista" : "Sair do evento"}</button>
      </div>
    </dialog>}
    {requests.length > 0 && <section aria-labelledby="participation-title" className="space-y-3">
      <h2 id="participation-title" className="font-heading text-xl font-semibold">Pedidos de participação</h2><p className="text-sm text-app-ink-muted">Acompanhe a decisão do organizador. Solicitar participação ainda não confirma sua presença.</p>
      <AppSurface className="divide-y divide-app-line">{requests.map(request => <div key={request._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0">{request.event.published ? <Link className="break-words font-semibold text-app-brand-ink" href={`/e/${request.eventId}`}>{request.event.eventName}</Link> : <p className="break-words font-semibold">{request.event.eventName}</p>}<p className="mt-1 text-sm text-app-ink-muted">{requestLabels[request.status]}</p></div>{request.status === "pending" && <ControlButton type="button" disabled={cancellingRequestId === request._id} onClick={() => void cancelParticipationRequest(request)} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-app-line px-3 text-sm font-semibold text-app-danger-ink"><XCircle aria-hidden="true" className="size-4" />{cancellingRequestId === request._id ? "Cancelando…" : "Cancelar solicitação"}</ControlButton>}</div>)}</AppSurface>
    </section>}


  </AppPage>;
}
