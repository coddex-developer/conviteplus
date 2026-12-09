"use client";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays,
  ChevronRight,
  MapPin,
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
import { guestEventFilter, guestEventMatches, guestEventTime, guestFilterHref, needsGuestResponse, sortGuestEvents } from "@/features/guest/ui/guest-presentation";

type GuestResponse = {
  _id: string;
  eventId: string;
  name: string;
  status: GuestStatus;
  companionCount: number;
    childCompanionCount?: number;
  event: EventCore & { image: string; deadlinePassed?: boolean };
};

export type ParticipationRequest = {
  _id: string;
  eventId: string;
  status: "pending" | "approved" | "rejected";
  updatedAt: string;
  event: { eventName: string; published: boolean };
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

export function GuestDashboardClient({ view = "overview", ticketingEnabled = false }: { view?: "overview" | "events"; ticketingEnabled?: boolean } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { account, openSettings } = useGuestSettings();
  const [now, setNow] = useState(0);
  const [data, setData] = useState<GuestDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedCount, setLoadedCount] = useState(0);
  const dashboardRequest = useRef<AbortController | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancellingRequestId, setCancellingRequestId] = useState("");
  const searchQuery = (searchParams.get("q") ?? "").slice(0, 100);
  const selectedFilter = guestEventFilter(searchParams.get("status"));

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

  const filteredResponses = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("pt-BR");
    if (!data) return [];
    return sortGuestEvents(data.responses, now).filter((item) =>
      guestEventMatches(item, selectedFilter, now) && (item.event.deadlinePassed || confirmationDeadlinePassed(item.event.rsvpDeadline, now) ? [item.event.eventName] : [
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
  }, [data, searchQuery, selectedFilter, now]);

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
  const ordered = sortGuestEvents(data.responses, now);
  const nextEvent = ordered.find(row => row.status !== "declined" && guestEventTime(row.event) >= now);
  const pending = ordered.filter(row => needsGuestResponse(row, now));
  const visible = view === "overview" ? ordered.filter(row => guestEventTime(row.event) >= now).slice(0, 4) : filteredResponses;
  const currentList = guestFilterHref("/convidado/convites", searchQuery, selectedFilter);
  const detailHref = (id: string) => `/convidado/convites/${id}?${new URLSearchParams({ returnTo: currentList })}`;

  return <AppPage className="space-y-5 sm:space-y-7" data-guest-journey={view}>
    {view === "overview" ? <>
      <DashboardWelcome role="guest" name={account.name} />
      <section aria-label="Seus convites e ingressos" className="grid grid-cols-2 gap-3">
        <DashboardMetric label="Meus convites" value={data.responses.length} href="/convidado/convites" icon={Mail} tone="lilac" />
        {ticketingEnabled ? <DashboardMetric label="Meus ingressos" value={<span className="text-sm sm:text-base">Abrir carteira</span>} href="/convidado/ingressos" icon={Ticket} tone="green" /> : <DashboardMetric label="Presença confirmada" value={data.responses.filter(item => item.status === "confirmed").length} href="/convidado/convites?status=confirmed" icon={CircleCheck} tone="green" />}
      </section>
    </> : <PageHeader eyebrow="Área do convidado" title="Meus convites" description="Encontre seus eventos e consulte a resposta registrada em cada convite."
      actions={ticketingEnabled ? <Link href="/convidado/ingressos" className="inline-flex min-h-11 items-center rounded-xl border border-app-line bg-app-surface px-4 text-sm font-semibold">Abrir meus ingressos</Link> : undefined} />}
    {googleErrorMessage && <p className="rounded-xl border border-app-warning bg-app-warning-soft p-4 text-sm text-app-warning-ink" role="alert">{googleErrorMessage}</p>}

    {view === "overview" && <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <AppSurface aria-labelledby="next-event-title" className="space-y-4 p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-app-brand-ink">Próximo evento</p>
        {nextEvent ? <>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <h2 id="next-event-title" className="break-words font-heading text-xl font-bold sm:text-2xl">{nextEvent.event.eventName}</h2>
              {!nextEvent.event.deadlinePassed && <p className="flex flex-wrap items-center gap-2 text-sm"><CalendarDays aria-hidden="true" className="size-4 shrink-0" />{formatEventDate(nextEvent.event.dateOfEvent)} · {nextEvent.event.timeOfEvent}</p>}
              <p className="text-sm text-app-ink-muted">Sua resposta: <strong className={nextEvent.status === "confirmed" ? "text-app-success-ink" : "text-app-ink"}>{responseLabels[nextEvent.status]}</strong></p>
            </div>
            {nextEvent.event.image && !nextEvent.event.deadlinePassed && <div aria-hidden="true" className="size-20 shrink-0 rounded-xl bg-app-surface-muted bg-cover bg-center sm:size-24" style={{backgroundImage: `url("${nextEvent.event.image}")`}} />}
          </div>
          <Link href={detailHref(nextEvent.eventId)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-app-brand px-4 text-sm font-semibold text-app-brand-fg">{needsGuestResponse(nextEvent, now) ? "Responder ao convite" : "Ver detalhes do evento"}<ChevronRight aria-hidden="true" className="size-4" /></Link>
        </> : <><h2 id="next-event-title" className="font-heading text-xl font-semibold">Sua agenda está livre</h2><p className="text-sm leading-6 text-app-ink-muted">Os convites vinculados ao seu e-mail aparecerão aqui. Se recebeu um link, abra-o para responder.</p><Link href="/convidado/convites" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Consultar todos os convites</Link></>}
      </AppSurface>
      <AppSurface aria-labelledby="pending-events-title" className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3"><h2 id="pending-events-title" className="font-heading text-lg font-semibold">Respostas pendentes</h2><span className="rounded-full bg-app-warning-soft px-3 py-1 text-sm font-semibold text-app-warning-ink">{pending.length}</span></div>
        {pending.length ? <ul className="mt-3 divide-y divide-app-line">{pending.slice(0, 3).map(row => <li key={row._id}><Link href={detailHref(row.eventId)} className="flex min-h-14 items-center justify-between gap-3 py-3 text-sm"><span className="min-w-0"><span className="block break-words font-semibold">{row.event.eventName}</span><span className="mt-1 block text-xs text-app-ink-muted">{formatEventDate(row.event.dateOfEvent)} · {row.status === "maybe" ? "Você respondeu talvez" : "Sua resposta ainda não foi enviada"}</span></span><ChevronRight aria-hidden="true" className="size-4 shrink-0" /></Link></li>)}</ul> : <p className="mt-3 text-sm leading-6 text-app-ink-muted">Nenhuma resposta pendente. Você pode rever suas presenças nos detalhes de cada evento.</p>}
        {pending.length > 3 && <Link href="/convidado/convites?status=pending" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Ver as {pending.length} pendências</Link>}
      </AppSurface>
    </div>}

    <section aria-labelledby="guest-events-title" className="space-y-4" id="my-events">
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 id="guest-events-title" className="font-heading text-xl font-semibold">{view === "overview" ? "Próximos convites" : "Seus eventos"}</h2>{view === "overview" && <Link href="/convidado/convites" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Ver todos ({data.responses.length})</Link>}</div>
      {view === "events" && <AppSurface as="form" key={searchParams.toString()} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-end" onSubmit={event => {
        event.preventDefault(); const values = new FormData(event.currentTarget);
        router.replace(guestFilterHref("/convidado/convites", String(values.get("q") ?? ""), guestEventFilter(String(values.get("status") ?? ""))), { scroll: false });
      }}>
        <label className="block space-y-1.5 text-sm font-medium"><span>Buscar convite</span><span className="relative block"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 size-4 text-app-ink-muted" /><ControlInput name="q" defaultValue={searchQuery} maxLength={100} type="search" placeholder="Evento, local ou cidade" className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface py-2 pl-9 pr-3" /></span></label>
        <label className="block space-y-1.5 text-sm font-medium"><span>Mostrar</span><ControlSelect name="status" defaultValue={selectedFilter} className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3"><option value="all">Todos os convites</option><option value="upcoming">Próximos eventos</option><option value="pending">Respostas pendentes</option><option value="confirmed">Presença confirmada</option><option value="past">Eventos anteriores</option></ControlSelect></label>
        <ControlButton type="submit" className="min-h-11 rounded-xl bg-app-brand px-4 font-semibold text-app-brand-fg">Aplicar filtros</ControlButton>
        {(searchQuery || selectedFilter !== "all") && <div className="flex flex-wrap items-center justify-between gap-2 text-sm sm:col-span-3"><p role="status">{visible.length} convite(s) encontrado(s).</p><Link href="/convidado/convites" className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink">Limpar filtros</Link></div>}
      </AppSurface>}
      {visible.length === 0 ? <AppSurface className="space-y-2 p-6"><h3 className="font-semibold">{data.responses.length ? "Nenhum convite nesta seleção" : "Seus convites aparecerão aqui"}</h3><p className="text-sm leading-6 text-app-ink-muted">{data.responses.length ? "Altere os filtros ou consulte todos os convites, incluindo eventos anteriores." : "Abra o link enviado pelo organizador e use este mesmo e-mail para confirmar sua presença."}</p><Link href={data.responses.length ? "/convidado/convites" : "/ajuda"} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">{data.responses.length ? "Ver todos os convites" : "Como acessar um convite"}</Link></AppSurface> : <AppSurface className="divide-y divide-app-line overflow-hidden">
        {visible.map(item => <Link key={item._id} href={detailHref(item.eventId)} className="group flex min-w-0 flex-col gap-3 p-4 hover:bg-app-surface-muted sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0"><h3 className="break-words font-heading text-lg font-semibold">{item.event.eventName}</h3><p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-app-ink-muted"><span className="inline-flex items-center gap-1.5"><CalendarDays aria-hidden="true" className="size-4" />{formatEventDate(item.event.dateOfEvent)} · {item.event.timeOfEvent}</span>{!item.event.deadlinePassed && <span className="inline-flex items-center gap-1.5"><MapPin aria-hidden="true" className="size-4" />{item.event.city}, {item.event.state}</span>}</p></div>
          <div className="flex shrink-0 items-center justify-between gap-4"><span className="rounded-full bg-app-surface-muted px-3 py-1 text-xs font-semibold">{responseLabels[item.status]}</span><span className="inline-flex items-center gap-1 text-sm font-semibold text-app-brand-ink">{needsGuestResponse(item, now) ? "Responder" : "Detalhes"}<ChevronRight aria-hidden="true" className="size-4" /></span></div>
        </Link>)}
      </AppSurface>}
    </section>

    {data.requests.length > 0 && <section aria-labelledby="participation-title" className="space-y-3">
      <h2 id="participation-title" className="font-heading text-xl font-semibold">Pedidos de participação</h2><p className="text-sm text-app-ink-muted">Acompanhe a decisão do organizador. Solicitar participação ainda não confirma sua presença.</p>
      <AppSurface className="divide-y divide-app-line">{data.requests.map(request => <div key={request._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0">{request.event.published ? <Link className="break-words font-semibold text-app-brand-ink" href={`/e/${request.eventId}`}>{request.event.eventName}</Link> : <p className="break-words font-semibold">{request.event.eventName}</p>}<p className="mt-1 text-sm text-app-ink-muted">{requestLabels[request.status]}</p></div>{request.status === "pending" && <ControlButton type="button" disabled={cancellingRequestId === request._id} onClick={() => void cancelParticipationRequest(request)} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-app-line px-3 text-sm font-semibold text-app-danger-ink"><XCircle aria-hidden="true" className="size-4" />{cancellingRequestId === request._id ? "Cancelando…" : "Cancelar solicitação"}</ControlButton>}</div>)}</AppSurface>
    </section>}
    {view === "overview" && ticketingEnabled && <AppSurface className="p-4"><Link href="/convidado/ingressos" className="flex min-h-11 items-center gap-3 font-semibold"><Ticket aria-hidden="true" className="size-5 text-app-brand-ink" /><span className="min-w-0 flex-1">Histórico de compras e ingressos</span><ChevronRight aria-hidden="true" className="size-4 shrink-0" /></Link></AppSurface>}
    {view === "overview" && <AppSurface className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">Seus dados de contato</h2><p className="mt-1 text-sm text-app-ink-muted">{!account.phone ? "Adicionar telefone é opcional. Você pode atualizar seus dados quando quiser." : "Mantenha o e-mail e o telefone atualizados para receber informações dos eventos."}</p></div><ControlButton type="button" onClick={openSettings} className="min-h-11 shrink-0 rounded-xl border border-app-line px-4 text-sm font-semibold">Revisar minha conta</ControlButton></AppSurface>}
  </AppPage>;
}
