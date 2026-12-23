"use client";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import styles from "./invitation-promo.module.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays,
  ChevronRight,
  Clock, SlidersHorizontal, Sparkles,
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
import { guestEventFilter, guestEventMatches, guestEventTime, guestListHref, needsGuestResponse, sortGuestEvents } from "@/features/guest/ui/guest-presentation";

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

const badge = {
  confirmed: "bg-app-success-soft text-app-success-ink",
  pending: "bg-app-warning-soft text-app-warning-ink",
  maybe: "bg-app-brand-soft text-app-brand-ink",
  declined: "bg-app-danger-soft text-app-danger-ink",
};

function InvitationCard({ row, href, now }: { row: GuestResponse; href: string; now: number }) {
  const event = row.event;
  const hidden = event.deadlinePassed || confirmationDeadlinePassed(event.rsvpDeadline, now);
  const past = guestEventTime(event) < now;
  const image = !hidden && event.image || "/images/dashboard/envelope.webp";
  return <Link href={href} className="flex min-w-0 items-center gap-3 rounded-2xl border border-app-line bg-app-surface p-3 shadow-sm transition-colors hover:border-app-brand">
    <span aria-hidden="true" className="size-14 shrink-0 rounded-xl bg-app-surface-muted bg-cover bg-center min-[375px]:size-[72px]" style={{ backgroundImage: `url("${image}")` }} />
    <span className="min-w-0 flex-1 space-y-1">
      <strong className="block break-words font-heading text-sm font-semibold sm:text-base">{event.eventName}</strong>
      {!hidden && <span className="flex flex-wrap items-center gap-1 text-xs text-app-ink-muted"><CalendarDays aria-hidden="true" className="size-3.5" />{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}</span>}
      <span className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className={`rounded-full px-2 py-0.5 font-semibold ${past ? "bg-app-surface-muted text-app-ink-muted" : badge[row.status]}`}>{responseLabels[row.status]}</span>
        {past && <span>Anterior</span>}
        {!hidden && <span className="break-words text-app-ink-muted">{[event.city, event.state].filter(Boolean).join(", ")}</span>}
        {needsGuestResponse(row, now) && <span className="font-semibold text-app-brand-ink">Responder</span>}
      </span>
    </span>
    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-brand-ink" />
  </Link>;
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
    <span aria-hidden="true" className={styles.art}><Sparkles /></span>
    <span className="relative block max-w-[68%] space-y-2">
      <strong className="block font-heading text-lg leading-tight sm:text-xl">Agora é a sua vez de celebrar!</strong>
      <span className="block text-sm">Crie seu convite digital e compartilhe com quem você ama.</span>
      <span className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#315bb5] px-3 text-sm font-semibold text-white">Criar meu convite <ChevronRight aria-hidden="true" className="size-4" /></span>
    </span>
  </Link>;
}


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

  const [expanded, setExpanded] = useState(false);
  const city = searchParams.get("city") ?? "";
  const from = searchParams.get("from") ?? "";
  const until = searchParams.get("until") ?? "";
  const answer = searchParams.get("answer") ?? "";
  const alphabetical = searchParams.get("order") === "name";
  const visible = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("pt-BR");
    if (!data) return [];
    if (view === "overview") return sortGuestEvents(data.responses, now);
    const rows = sortGuestEvents(data.responses, now).filter((item) =>
      (!answer || item.status === answer) &&
      (!city || (!item.event.deadlinePassed && !confirmationDeadlinePassed(item.event.rsvpDeadline, now) && (item.event.city ?? "").toLocaleLowerCase("pt-BR").includes(city.toLocaleLowerCase("pt-BR")))) &&
      (!from || item.event.dateOfEvent >= from) && (!until || item.event.dateOfEvent <= until) &&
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
    return alphabetical ? rows.sort((a, b) => a.event.eventName.localeCompare(b.event.eventName, "pt-BR")) : rows;
  }, [view, data, searchQuery, selectedFilter, now, answer, city, from, until, alphabetical]);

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
  const past = ordered.filter(row => guestEventTime(row.event) < now);
  const currentList = view === "overview" ? "/convidado/convites" : guestListHref(searchQuery, selectedFilter, new URLSearchParams(searchParams.toString()));
  const detailHref = (id: string) => `/convidado/convites/${id}?${new URLSearchParams({ returnTo: currentList })}`;
  const cards = (rows: GuestResponse[]) => <div className="grid gap-3 lg:grid-cols-2">
    {rows.map(row => <InvitationCard key={row._id} row={row} now={now} href={detailHref(row.eventId)} />)}
  </div>;
  const group = (title: string, rows: GuestResponse[], status: "pending" | "upcoming" | "past") =>
    rows.length > 0 && <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-semibold">{title}</h2>
        <Link href={"/convidado/convites?status=" + status} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Ver todos</Link>
      </div>
      {cards(rows.slice(0, 3))}
    </section>;
  const active = [city, from, until, answer, alphabetical, selectedFilter !== "all"].filter(Boolean).length;

  return <AppPage className="space-y-5 pt-2 pb-12 sm:space-y-7" data-guest-journey={view}>
    {view === "overview" ? <>
      <DashboardWelcome role="guest" name={account.name} />
      <section aria-label="Seus convites e ingressos" className="grid grid-cols-2 gap-3">
        <DashboardMetric label="Meus convites" value={data.responses.length} href="/convidado/convites" icon={Mail} tone="lilac" />
        {ticketingEnabled ? <DashboardMetric label="Meus ingressos" value={<span className="text-sm sm:text-base">Abrir carteira</span>} href="/convidado/ingressos" icon={Ticket} tone="green" /> : <DashboardMetric label="Presença confirmada" value={data.responses.filter(item => item.status === "confirmed").length} href="/convidado/convites?status=confirmed" icon={CircleCheck} tone="green" />}
      </section>
    </> : <PageHeader title="Meus convites" description="Consulte seus eventos e respostas."
      actions={ticketingEnabled ? <Link href="/convidado/ingressos" className="inline-flex min-h-11 items-center rounded-xl border border-app-line bg-app-surface px-4 text-sm font-semibold">Meus ingressos</Link> : undefined} />}
    {googleErrorMessage && <p className="rounded-xl border border-app-warning bg-app-warning-soft p-4 text-sm text-app-warning-ink" role="alert">{googleErrorMessage}</p>}

    {view === "overview" ? <>
      {group("Respostas pendentes", pending, "pending")}
      {group("Próximos eventos", upcoming, "upcoming")}
      {!data.responses.length && <AppSurface className="p-5">Sua agenda está livre. Abra o link recebido para responder ao primeiro convite.</AppSurface>}
      <InvitationPromo />
      {group("Eventos anteriores", past, "past")}
    </> : <section aria-label="Seus eventos" className="space-y-3" id="my-events">
      <form key={currentList} className="space-y-2" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const params = new URLSearchParams();
        values.forEach((value, key) => params.set(key, String(value)));
        let status = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-status");
        if (status) params.delete("answer");
        if (params.get("answer") && ["pending", "confirmed"].includes(params.get("status") ?? "")) status = "all";
        if (params.get("from") && params.get("until") && params.get("from")! > params.get("until")!) {
          toast.error("A data inicial deve vir antes da data final.");
          return;
        }
        setExpanded(false);
        router.replace(guestListHref(params.get("q") ?? "", guestEventFilter(status ?? params.get("status")), params), { scroll: false });
      }}>
        <button type="submit" hidden>Buscar</button>
        <div className="grid grid-cols-3 rounded-xl border border-app-line bg-app-surface p-1">
          {([["all", "Todos", Mail], ["pending", "Pendentes", Clock], ["confirmed", "Confirmados", CircleCheck]] as const).map(([key, label, Icon]) =>
            <button type="submit" data-status={key} key={key} aria-pressed={selectedFilter === key && !answer} className="flex min-h-11 flex-col items-center justify-center rounded-lg text-xs font-semibold text-app-ink-muted aria-pressed:bg-app-brand aria-pressed:text-app-brand-fg"><Icon aria-hidden="true" className="size-4" />{label}</button>)}
        </div>
        <div className="flex gap-2">
          <label className="min-w-0 flex-1"><span className="sr-only">Buscar convite</span><ControlInput name="q" defaultValue={searchQuery} maxLength={100} type="search" enterKeyHint="search" placeholder="Buscar convite…" className="min-h-11 w-full rounded-xl border border-app-line bg-app-surface px-3" /></label>
          <button type="submit" aria-label="Pesquisar" className="grid size-11 place-items-center rounded-xl border border-app-line bg-app-surface"><Search className="size-4" /></button>
          <button type="button" aria-expanded={expanded} aria-controls="guest-options" onClick={() => setExpanded(!expanded)} className="flex min-h-11 items-center gap-1 rounded-xl border border-app-line bg-app-surface px-3 text-sm font-semibold"><SlidersHorizontal aria-hidden="true" className="size-4" />Filtros{active > 0 && ` (${active})`}</button>
        </div>
        <div id="guest-options" hidden={!expanded}>
          <div className="grid gap-3 rounded-2xl border border-app-line bg-app-surface p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <label>Mostrar<ControlSelect name="status" defaultValue={selectedFilter} className="min-h-11 w-full"><option value="all">Todos os convites</option><option value="upcoming">Próximos eventos</option><option value="pending">Respostas pendentes</option><option value="confirmed">Presença confirmada</option><option value="past">Eventos anteriores</option></ControlSelect></label>
            <label>Outras respostas<ControlSelect name="answer" defaultValue={answer} className="min-h-11 w-full"><option value="">Qualquer</option><option value="maybe">Talvez</option><option value="declined">Não vou</option></ControlSelect></label>
            <label>Cidade<ControlInput name="city" defaultValue={city} maxLength={80} className="min-h-11 w-full" /></label>
            <label>De<ControlInput type="date" name="from" defaultValue={from} className="min-h-11 w-full min-w-0" /></label>
            <label>Até<ControlInput type="date" name="until" defaultValue={until} className="min-h-11 w-full min-w-0" /></label>
            <label>Ordenar por<ControlSelect name="order" defaultValue={alphabetical ? "name" : ""} className="min-h-11 w-full"><option value="">Data</option><option value="name">Nome</option></ControlSelect></label>
            <button type="submit" className="min-h-11 rounded-xl bg-app-brand font-semibold text-app-brand-fg">Aplicar filtros</button>
          </div>
        </div>
      </form>
      <div className="flex items-center justify-between text-xs text-app-ink-muted">
        <span role="status">{visible.length} {visible.length === 1 ? "convite encontrado" : "convites encontrados"}</span>
        {(active > 0 || searchQuery) && <Link href="/convidado/convites" className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink">Limpar filtros</Link>}
      </div>
      {visible.length ? cards(visible) : <AppSurface className="p-5">{data.responses.length ? "Nenhum convite nesta seleção. Tente mudar os filtros." : <Link href="/ajuda">Seus convites aparecerão aqui. Saiba como acessar um convite.</Link>}</AppSurface>}
      <InvitationPromo />
    </section>}

    {data.requests.length > 0 && <section aria-labelledby="participation-title" className="space-y-3">
      <h2 id="participation-title" className="font-heading text-xl font-semibold">Pedidos de participação</h2><p className="text-sm text-app-ink-muted">Acompanhe a decisão do organizador. Solicitar participação ainda não confirma sua presença.</p>
      <AppSurface className="divide-y divide-app-line">{data.requests.map(request => <div key={request._id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0">{request.event.published ? <Link className="break-words font-semibold text-app-brand-ink" href={`/e/${request.eventId}`}>{request.event.eventName}</Link> : <p className="break-words font-semibold">{request.event.eventName}</p>}<p className="mt-1 text-sm text-app-ink-muted">{requestLabels[request.status]}</p></div>{request.status === "pending" && <ControlButton type="button" disabled={cancellingRequestId === request._id} onClick={() => void cancelParticipationRequest(request)} className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-app-line px-3 text-sm font-semibold text-app-danger-ink"><XCircle aria-hidden="true" className="size-4" />{cancellingRequestId === request._id ? "Cancelando…" : "Cancelar solicitação"}</ControlButton>}</div>)}</AppSurface>
    </section>}
    {view === "overview" && ticketingEnabled && <AppSurface className="p-4"><Link href="/convidado/ingressos" className="flex min-h-11 items-center gap-3 font-semibold"><Ticket aria-hidden="true" className="size-5 text-app-brand-ink" /><span className="min-w-0 flex-1">Histórico de compras e ingressos</span><ChevronRight aria-hidden="true" className="size-4 shrink-0" /></Link></AppSurface>}
    {view === "overview" && <AppSurface className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">Seus dados de contato</h2><p className="mt-1 text-sm text-app-ink-muted">{!account.phone ? "Adicionar telefone é opcional. Você pode atualizar seus dados quando quiser." : "Mantenha o e-mail e o telefone atualizados para receber informações dos eventos."}</p></div><ControlButton type="button" onClick={openSettings} className="min-h-11 shrink-0 rounded-xl border border-app-line px-4 text-sm font-semibold">Revisar minha conta</ControlButton></AppSurface>}
  </AppPage>;
}
