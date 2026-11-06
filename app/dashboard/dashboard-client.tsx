"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { EventCard } from "@/components/dashboard/event-card";
import { EventFormDialog } from "@/components/dashboard/event-form-dialog";
import {
  DashboardEventsResponse,
  DashboardSummary,
  ManagedEvent,
  Pagination,
} from "@/lib/event-management-types";

const PAGE_SIZE = 10;

const emptySummary: DashboardSummary = {
  events: 0,
  pending: 0,
  confirmedPeople: 0,
};

const firstPage: Pagination = {
  page: 1,
  pageSize: PAGE_SIZE,
  total: 0,
  totalPages: 1,
};

export default function DashboardClient() {
  const router = useRouter();
  const [events, setEvents] = useState<ManagedEvent[]>([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [summary, setSummary] = useState(emptySummary);
  const [pagination, setPagination] = useState(firstPage);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);

  const loadEvents = useCallback(async (requestedPage: number, search: string) => {
    const searchParams = new URLSearchParams({ page: String(requestedPage) });
    if (search) searchParams.set("search", search);
    const response = await fetch(`/api/dashboard/events?${searchParams}`, {
      cache: "no-store",
    });
    if (response.status === 401) {
      router.replace("/login");
      return;
    }

    const data = (await response.json()) as
      | DashboardEventsResponse
      | { message?: string };
    if (!response.ok || !("events" in data)) {
      throw new Error(
        !("events" in data) && data.message
          ? data.message
          : "Não foi possível carregar os eventos.",
      );
    }
    setEvents(data.events);
    setSummary(data.summary);
    setPagination(data.pagination);
    if (data.pagination.page !== requestedPage) setPage(data.pagination.page);
  }, [router]);

  function refreshEvents() {
    setPage(1);
    void loadEvents(1, debouncedQuery).catch((error: unknown) => {
      toast.error("Não foi possível atualizar a lista", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    });
  }

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadEvents(page, debouncedQuery)
        .catch((error: unknown) => {
          toast.error("Erro ao carregar eventos", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [debouncedQuery, loadEvents, page]);

  async function logout() {
    try {
      const response = await fetch("/api/auth", { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      router.replace("/login");
    } catch (error) {
      toast.error("Erro ao sair", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
      <div className="mx-auto w-full max-w-7xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-5">
          <Link className="flex items-center gap-3" href="/">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground shadow-sm shadow-primary/20">
              C+
            </span>
            <span className="font-heading text-lg font-semibold tracking-tight">
              ConvitePlus
            </span>
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary sm:inline-flex">
              PAINEL
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              className="rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-card hover:text-foreground"
              href="/"
            >
              Ver eventos públicos
            </Link>
            <button
              className="rounded-xl border border-border/80 bg-card px-3.5 py-2 text-sm font-medium transition hover:border-primary/30 hover:text-primary"
              onClick={logout}
              type="button"
            >
              Sair
            </button>
          </div>
        </header>

        <section className="flex flex-col gap-5 pt-9 sm:flex-row sm:items-end sm:justify-between sm:pt-12">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              Seu espaço de celebração
            </p>
            <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Seus eventos
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
              Encontre um evento, acompanhe as confirmações e organize cada detalhe.
            </p>
          </div>
          <button
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/15 transition hover:opacity-90"
            onClick={() => setFormOpen(true)}
            type="button"
          >
            <span aria-hidden="true" className="text-lg leading-none">+</span>
            Criar evento
          </button>
        </section>

        <section
          aria-label="Resumo dos eventos"
          className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          {[
            { label: "Eventos criados", value: summary.events, tone: "text-primary" },
            { label: "Pessoas confirmadas", value: summary.confirmedPeople, tone: "text-emerald-700" },
            { label: "Convidados pendentes", value: summary.pending, tone: "text-amber-700" },
          ].map((stat) => (
            <article
              className="rounded-2xl border border-border/70 bg-card/90 p-5 shadow-sm shadow-primary/[0.03] sm:p-6"
              key={stat.label}
            >
              <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
              <p className={`mt-3 font-heading text-3xl font-semibold tracking-tight ${stat.tone}`}>
                {stat.value}
              </p>
            </article>
          ))}
        </section>

        <section aria-labelledby="event-list-heading" className="pt-10">
          <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                Lista de eventos
              </p>
              <h2
                className="mt-1 font-heading text-2xl font-semibold"
                id="event-list-heading"
              >
                Gerencie seus convites
              </h2>
            </div>
            <label className="relative block w-full sm:max-w-sm">
              <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-lg text-muted-foreground">
                ⌕
              </span>
              <span className="sr-only">Buscar eventos</span>
              <input
                className="h-12 w-full rounded-xl border border-border/80 bg-card pl-11 pr-4 text-sm shadow-sm outline-none transition placeholder:text-muted-foreground/80 focus:border-primary focus:ring-4 focus:ring-primary/10"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por evento ou local..."
                type="search"
                value={query}
              />
            </label>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-border/70 bg-card p-10 text-center text-sm text-muted-foreground">
              Carregando eventos...
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 px-5 py-14 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-xl text-primary">
                ✦
              </span>
              <h3 className="mt-4 font-heading text-lg font-semibold">
                {summary.events === 0 && !query.trim()
                  ? "Seu próximo evento começa aqui"
                  : "Nenhum evento encontrado"}
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                {summary.events === 0 && !query.trim()
                  ? "Crie seu primeiro evento e compartilhe o convite com seus convidados."
                  : "Tente buscar por outro nome de evento, cidade ou endereço."}
              </p>
              {summary.events === 0 && !query.trim() && (
                <button
                  className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
                  onClick={() => setFormOpen(true)}
                  type="button"
                >
                  Criar meu primeiro evento
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => (
                <EventCard event={event} key={event._id} />
              ))}
            </div>
          )}

          {!loading && pagination.totalPages > 1 && (
            <nav
              aria-label="Paginação dos eventos"
              className="mt-6 flex flex-col gap-3 rounded-2xl border border-border/70 bg-card px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
            >
              <p className="text-xs text-muted-foreground">
                Exibindo {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, pagination.total)} de {pagination.total} eventos
              </p>
              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <button
                  className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  type="button"
                >
                  Anterior
                </button>
                <span aria-live="polite" className="min-w-24 text-center text-xs text-muted-foreground">
                  Página {page} de {pagination.totalPages}
                </span>
                <button
                  className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted disabled:pointer-events-none disabled:opacity-50"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                >
                  Próxima
                </button>
              </div>
            </nav>
          )}
        </section>
      </div>

      {formOpen && (
        <EventFormDialog
          onOpenChange={setFormOpen}
          onSaved={refreshEvents}
          open={formOpen}
        />
      )}
    </main>
  );
}
