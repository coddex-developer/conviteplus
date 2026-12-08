"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  MapPin,
  Search,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { confirmationDeadlinePassed } from "@/lib/invitation-visibility";
import { formatEventDate } from "@/lib/date-format";
import { EventCore, GuestStatus } from "@/lib/event-management-types";
import type { GuestAccount } from "@/components/guest/guest-account-settings-dialog";
import { useGuestSettings } from "@/components/guest/contexts/GuestSettingsContext";
import { GuestProfileModal } from "@/components/guest/guest-profile-modal";
import { PageSpinner } from "@/components/ui/page-spinner";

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

export function GuestDashboardClient({ view = "overview" }: { view?: "overview" | "events" } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { account, setAccount, openSettings } = useGuestSettings();
  const [now, setNow] = useState(0);
  const [data, setData] = useState<GuestDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedCount, setLoadedCount] = useState(0);
  const dashboardRequest = useRef<AbortController | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancellingRequestId, setCancellingRequestId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);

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

  useEffect(() => {
    if (view === "events" || account.migrationRequired || account.phone) return;
    const timer = window.setTimeout(() => setProfileOpen(true), 0);
    return () => window.clearTimeout(timer);
  }, [account.migrationRequired, account.phone, view]);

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
        toast.error("Pedido cancelado, mas o dashboard não foi atualizado", {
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
    if (!query || !data) return data?.responses ?? [];
    return data.responses.filter((item) =>
      (item.event.deadlinePassed || confirmationDeadlinePassed(item.event.rsvpDeadline, now) ? [item.event.eventName] : [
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
  }, [data, searchQuery, now]);

  if (loading) {
    return <PageSpinner label={loadedCount ? `Carregando seus convites: ${loadedCount} encontrados` : "Carregando painel do convidado"} />;
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-lg px-4 py-12 text-center">
        {!loadError && <PageSpinner mode="section" label="Verificando sessão" />}
        {loadError && <p role="alert">{loadError}</p>}
        {loadError && (
          <button className="mt-4 rounded-xl border px-4 py-2" onClick={() => void refreshDashboard()} type="button">
            Tentar novamente
          </button>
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
                ? "O Google não confirmou sua identidade. Tente novamente ou confira a configuração do OAuth."
                : googleError === "cancelled"
                  ? "O vínculo com Google foi cancelado."
                  : googleError === "state"
                    ? "A tentativa expirou ou não é mais válida. Inicie o vínculo com Google novamente."
                    : googleError === "server"
                      ? "Ocorreu um erro ao vincular sua conta. Tente novamente em alguns instantes."
                      : googleError
                        ? "Não foi possível vincular o Google. Tente novamente."
                        : "";
  const confirmedResponses = data.responses.filter(
    (response) => response.status === "confirmed",
  ).length;
  const pendingResponses = data.responses.filter(
    (response) => response.status === "pending" || response.status === "maybe",
  ).length;
  const createInvitationHref =
    "/entrar?next=" + encodeURIComponent("/organizador/eventos/novo");

  return (
    <main className="min-h-[calc(100vh-68px)] bg-app-canvas text-app-ink">

      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-14 pt-7 sm:px-6 sm:pt-10">
        {view === "events" ? (
          <header className="cp-enter mb-7">
            <p className="text-xs font-semibold tracking-[0.16em] text-app-brand-ink uppercase">Sua agenda</p>
            <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">Meus convites</h1>
          </header>
        ) : (
          <>
            <section className="cp-enter relative overflow-hidden rounded-[2rem] border border-app-line bg-app-surface p-5 shadow-app-sm sm:p-8">
              <div aria-hidden="true" className="absolute inset-y-0 right-0 w-2/5 bg-[radial-gradient(circle_at_70%_35%,var(--app-brand-soft),transparent_55%),radial-gradient(circle_at_95%_80%,var(--app-accent-soft),transparent_45%)]" />
              <div className="relative">
              <span className="rounded-full bg-app-brand-soft px-2.5 py-1 text-[10px] font-bold tracking-wide text-app-brand-ink sm:inline-flex">
                ÁREA DO CONVIDADO
              </span>
              <div className="mt-2 flex items-center gap-4">
                {account.googlePicture ? (
                  <span
                    aria-label={`Foto do perfil de ${account.name || "convidado"}`}
                    className="size-14 shrink-0 rounded-full border-2 border-background bg-cover bg-center shadow-md"
                    role="img"
                    style={{
                      backgroundImage: `url(${JSON.stringify(account.googlePicture)})`,
                    }}
                  />
                ) : null}
                <h1 className="truncate font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                  Olá{account.name ? `, ${account.name}` : ""}!
                </h1>
              </div>
              <p className="mt-2 text-sm text-app-ink-muted">
                Gerencie suas presenças e pedidos de participação.
              </p>
              </div>
            </section>

            {googleErrorMessage && (
              <p
                className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm leading-5 text-amber-950"
                role="alert"
              >
                {googleErrorMessage}
              </p>
            )}

            {!account.phone && (
              <section
                aria-labelledby="contact-phone-heading"
                className="mt-6 flex flex-col gap-4 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
              >
                <div>
                  <h2
                    className="font-heading text-lg font-semibold"
                    id="contact-phone-heading"
                  >
                    Adicione um telefone para contato
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    O telefone é opcional e pode
                    ser adicionado agora ou depois nas configurações da conta.
                  </p>
                </div>
                <button
                  className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                  onClick={openSettings}
                  type="button"
                >
                  Adicionar telefone
                </button>
              </section>
            )}

            {data.googleOAuthEnabled &&
              !account.googleLinked && (
                <section
                  aria-labelledby="google-link-heading"
                  className="mt-6 flex flex-col gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                  <div>
                    <h2
                      className="font-heading text-lg font-semibold"
                      id="google-link-heading"
                    >
                      Vincule sua conta Google
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Conecte o Google para entrar novamente após sua sessão
                      expirar. Seus eventos, respostas e pedidos serão preservados.
                    </p>
                  </div>
                  <a
                    className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                    href="/api/guest/auth/google?mode=link"
                  >
                    Vincular Google
                  </a>
                </section>
              )}
          </>
        )}

        {view === "overview" && (
          <section aria-label="Resumo dos seus convites" className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <article className="rounded-2xl border border-app-line bg-app-surface p-5 shadow-app-xs">
              <span className="flex size-9 items-center justify-center rounded-xl bg-app-brand-soft text-app-brand-ink">
                <CalendarDays className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-4 text-xs font-medium text-app-ink-muted">Convites recebidos</p>
              <p className="mt-1 font-heading text-3xl font-semibold">{data.responses.length}</p>
              <Link className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-app-brand-ink" href="/convidado/convites">
                Ver detalhes <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </article>
            <article className="rounded-2xl border border-app-line bg-app-surface p-5 shadow-app-xs">
              <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700">
                <CheckCircle2 className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-4 text-xs font-medium text-app-ink-muted">Presenças confirmadas</p>
              <p className="mt-1 font-heading text-3xl font-semibold">{confirmedResponses}</p>
              <p className="mt-2 text-xs text-app-ink-muted">Sua resposta já foi registrada.</p>
            </article>
            <article className="col-span-2 rounded-2xl border border-app-line bg-app-surface p-5 shadow-app-xs lg:col-span-1">
              <span className="flex size-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700">
                <Clock3 className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-4 text-xs font-medium text-app-ink-muted">Aguardando resposta</p>
              <p className="mt-1 font-heading text-3xl font-semibold">{pendingResponses}</p>
              <p className="mt-2 text-xs text-app-ink-muted">Revise as celebrações pendentes.</p>
            </article>
          </section>
        )}

        <section className="mt-9 scroll-mt-24" id="my-events">
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            {data.responses.length > 0 && (
              <label className="relative block w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label="Buscar nos meus eventos"
                  className="h-11 w-full rounded-xl border border-border bg-card pl-10 pr-4 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10"
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Buscar evento, local ou cidade..."
                  type="search"
                  value={searchQuery}
                />
              </label>
            )}
          </div>
          {data.responses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 px-5 py-10 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <CalendarDays className="size-5" />
              </span>
              <p className="mt-4 font-medium">
                Ainda não há eventos na sua lista
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Explore os eventos públicos e solicite participação.
              </p>
              <Link
                className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                href="/"
              >
                Ver eventos
              </Link>
            </div>
          ) : filteredResponses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 px-5 py-10 text-center">
              <p className="font-medium">Nenhum evento encontrado</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tente buscar por outro nome, data ou local.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredResponses.map((item) => (item.event.deadlinePassed || confirmationDeadlinePassed(item.event.rsvpDeadline, now) ? (
                <Link key={item._id} href={`/convidado/convites/${item.eventId}`} className="rounded-2xl border border-app-line bg-app-surface p-4 shadow-app-xs"><h3 className="font-heading font-semibold break-words">{item.event.eventName}</h3><p className="mt-2 text-sm text-app-ink-muted">As confirmações deste evento foram encerradas.</p></Link>
              ) : (
                <Link
                  aria-label={`Ver detalhes do evento ${item.event.eventName}`}
                  className="group w-full overflow-hidden rounded-2xl border border-border/70 bg-card text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  href={`/convidado/convites/${item.eventId}`}
                  key={item._id}
                >
                  <div
                    aria-hidden="true"
                    className="relative h-36 bg-muted bg-cover bg-center transition duration-500 group-hover:scale-[1.02]"
                    style={{
                      backgroundImage: `linear-gradient(0deg, rgb(15 23 42 / 70%), rgb(15 23 42 / 0%)), url("${item.event.image}")`,
                    }}
                  >
                    <span className="absolute right-3 bottom-3 left-3 line-clamp-1 font-heading text-lg font-semibold text-white">
                      {item.event.eventName}
                    </span>
                  </div>
                  <div className="space-y-3 p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                        <CalendarDays className="size-4 shrink-0 text-primary" />
                        <span className="truncate">
                          {formatEventDate(item.event.dateOfEvent)} ·{" "}
                          {item.event.timeOfEvent}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                        {responseLabels[item.status]}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        <MapPin className="size-4 shrink-0 text-primary" />
                        <span className="truncate">
                          {item.event.city}, {item.event.state}
                        </span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                        Detalhes
                        <ChevronRight className="size-4" />
                      </span>
                    </div>
                  </div>
                </Link>
              )))}
            </div>
          )}
        </section>

        {view === "overview" && (
          <section className="relative mt-9 overflow-hidden rounded-[2rem] bg-[#21173c] px-6 py-8 text-white shadow-app-lg sm:px-9 sm:py-10">
            <div aria-hidden="true" className="decorative-background decorative-background-guest" />
            <div className="relative grid items-center gap-8 sm:grid-cols-[1fr_auto]">
              <div className="max-w-xl">
                <p className="text-[11px] font-bold tracking-[0.18em] text-[#cfb5ff]">
                  SEU PRÓXIMO MOMENTO ESPECIAL
                </p>
                <h2 className="mt-3 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                  Agora é a sua vez de celebrar.
                </h2>
                <p className="mt-4 max-w-lg text-sm leading-6 text-white/75 sm:text-base">
                  Crie convites incríveis, organize seus eventos e surpreenda seus convidados.
                </p>
                <Link
                  className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#b993f4] px-5 text-sm font-bold text-[#21173c] transition hover:bg-[#c9a9ff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
                  href={createInvitationHref}
                >
                  <Sparkles className="size-4" aria-hidden="true" />
                  Criar meu convite gratuito
                </Link>
              </div>
              <div aria-hidden="true" className="relative mx-auto hidden h-44 w-52 sm:block">
                <div className="absolute left-3 top-4 h-36 w-28 rotate-[-10deg] rounded-xl border border-white/20 bg-gradient-to-b from-[#fff9ed] to-[#eadcf4] shadow-2xl" />
                <div className="absolute right-5 top-0 grid h-40 w-32 rotate-[9deg] place-items-center rounded-xl border-[5px] border-white bg-[#fff8eb] shadow-2xl">
                  <div className="text-center text-[#9b7441]">
                    <Sparkles className="mx-auto size-7" />
                    <p className="mt-3 font-heading text-lg italic">Celebre</p>
                    <p className="mt-1 text-[8px] tracking-[0.18em]">SEU MOMENTO</p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        <section className="mt-9">
          <h2 className="font-heading text-2xl font-semibold">
            Histórico de pedidos de participação
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Eventos do catálogo precisam de aprovação do organizador.
          </p>
          {data.requests.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-border bg-card/70 p-6 text-sm text-muted-foreground">
              Você ainda não solicitou participação em outros eventos.
            </p>
          ) : (
            <div className="mt-4 grid gap-3">
              {data.requests.map((request) => (
                <article
                  className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
                  key={request._id}
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    {request.event.published ? (
                      <Link className="font-semibold hover:text-primary" href={`/e/${request.eventId}`}>
                        {request.event.eventName}
                      </Link>
                    ) : (
                      <span className="font-semibold">{request.event.eventName}</span>
                    )}
                    <span className="text-sm text-muted-foreground">{requestLabels[request.status]}</span>
                  </div>
                  {request.status === "pending" && (
                    <button
                      className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-destructive/20 px-3 text-sm font-semibold text-destructive transition hover:bg-destructive/5 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={cancellingRequestId === request._id}
                      onClick={() => void cancelParticipationRequest(request)}
                      type="button"
                    >
                      <XCircle className="size-4" />
                      {cancellingRequestId === request._id
                        ? "Cancelando..."
                        : "Cancelar solicitação"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
      <GuestProfileModal
        account={account}
        onOpenChange={setProfileOpen}
        onSaved={(profile) => setAccount({ ...account, ...profile })}
        open={profileOpen}
      />
    </main>
  );
}
