"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  Clock3,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { EventCard } from "@/components/dashboard/event-card";
import { EventFormDialog } from "@/components/dashboard/event-form-dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  const [adjustmentsOpen, setAdjustmentsOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedEvents, setSelectedEvents] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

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

  function setEventSelected(eventId: string, selected: boolean) {
    if (
      selected &&
      !selectedEvents.has(eventId) &&
      selectedEvents.size >= 100
    ) {
      toast.error("Limite de seleção atingido", {
        description: "Exclua até 100 eventos por vez.",
      });
      return;
    }
    setSelectedEvents((current) => {
      const next = new Set(current);
      if (selected) next.add(eventId);
      else next.delete(eventId);
      return next;
    });
  }

  function setVisibleEventsSelected(selected: boolean) {
    const additionalSelections = events.filter(
      (event) => !selectedEvents.has(event._id),
    ).length;
    if (
      selected &&
      selectedEvents.size + additionalSelections > 100
    ) {
      toast.error("Limite de seleção atingido", {
        description: "Exclua até 100 eventos por vez.",
      });
      return;
    }
    setSelectedEvents((current) => {
      const next = new Set(current);
      for (const event of events) {
        if (selected) {
          next.add(event._id);
        } else {
          next.delete(event._id);
        }
      }
      return next;
    });
  }

  function startEventSelection() {
    setSelectedEvents(new Set());
    setSelectionMode(true);
    setAdjustmentsOpen(false);
  }

  function cancelEventSelection() {
    setSelectedEvents(new Set());
    setSelectionMode(false);
  }

  async function deleteSelectedEvents() {
    if (selectedEvents.size === 0) return;
    setBulkDeleting(true);
    try {
      const response = await fetch("/api/dashboard/events", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selectedEvents] }),
      });
      const data = (await response.json()) as {
        message?: string;
        deletedCount?: number;
      };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível excluir os eventos.");
      }
      toast.success(
        data.deletedCount === 1
          ? "Evento excluído"
          : `${data.deletedCount ?? 0} eventos excluídos`,
      );
      setSelectedEvents(new Set());
      setSelectionMode(false);
      setBulkDeleteOpen(false);
      setPage(1);
      await loadEvents(1, debouncedQuery);
    } catch (error) {
      toast.error("Não foi possível excluir os eventos", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setBulkDeleting(false);
    }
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

  return (
    <main className="min-h-screen bg-app-canvas">
      <div className="mx-auto w-full max-w-7xl px-4 pt-8 pb-28 sm:px-6 sm:pt-10 sm:pb-24 lg:px-8">
        <PageHeader
          description="Encontre um evento, acompanhe as confirmações e organize cada detalhe."
          eyebrow="Seu espaço de celebração"
          title="Seus eventos"
        />

        <section
          aria-label="Resumo dos eventos"
          className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          <Stat
            hint="Entre publicados e rascunhos"
            icon={<CalendarDays className="size-4" />}
            label="Eventos criados"
            value={summary.events}
          />
          <Stat
            hint="Presenças já confirmadas"
            icon={<UserCheck className="size-4" />}
            label="Pessoas confirmadas"
            value={summary.confirmedPeople}
          />
          <Stat
            hint="Aguardando resposta dos convidados"
            icon={<Clock3 className="size-4" />}
            label="Convidados pendentes"
            value={summary.pending}
          />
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
            <div className="flex w-full items-center gap-2 sm:max-w-lg">
              {!selectionMode ? (
                <div className="relative shrink-0">
                  <button
                    aria-controls="event-adjustments-menu"
                    aria-expanded={adjustmentsOpen}
                    aria-label="Ajustes dos eventos"
                    className="inline-flex size-12 items-center justify-center rounded-xl border border-border/80 bg-card text-foreground shadow-sm transition hover:border-primary/30 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    onClick={() => setAdjustmentsOpen((open) => !open)}
                    type="button"
                  >
                    <Settings2 aria-hidden="true" className="size-5" />
                  </button>
                  {adjustmentsOpen && (
                    <div
                      className="absolute top-full left-0 z-30 mt-2 w-56 rounded-xl border border-border bg-card p-1.5 shadow-xl"
                      id="event-adjustments-menu"
                    >
                      <button
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-destructive transition hover:bg-destructive/5"
                        onClick={startEventSelection}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                        Excluir eventos
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  aria-label="Cancelar seleção de eventos"
                  className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-card text-foreground transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  onClick={cancelEventSelection}
                  type="button"
                >
                  <X aria-hidden="true" className="size-5" />
                </button>
              )}
              <label className="relative block min-w-0 flex-1">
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
          </div>

          {selectionMode && !loading && events.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/[0.03] px-4 py-3">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  aria-pressed={events.length > 0 && events.every((event) => selectedEvents.has(event._id))}
                  className="inline-flex items-center gap-2 text-sm font-semibold text-foreground hover:text-primary"
                  onClick={() =>
                    setVisibleEventsSelected(
                      !events.every((event) => selectedEvents.has(event._id)),
                    )
                  }
                  type="button"
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-5 items-center justify-center rounded border ${
                      events.every((event) => selectedEvents.has(event._id))
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background"
                    }`}
                  >
                    {events.every((event) => selectedEvents.has(event._id)) && (
                      <svg className="size-3.5" fill="none" viewBox="0 0 16 16">
                        <path d="m3 8 3.2 3.2L13 4.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                      </svg>
                    )}
                  </span>
                  {events.every((event) => selectedEvents.has(event._id))
                    ? "Desmarcar página"
                    : "Selecionar todos desta página"}
                </button>
                <span aria-live="polite" className="text-sm text-muted-foreground">
                  {selectedEvents.size} selecionado(s)
                  {pagination.total > events.length
                    ? " · Você pode selecionar eventos de outras páginas também."
                    : ""}
                </span>
              </div>
              <button
                className="inline-flex items-center gap-2 rounded-lg bg-destructive px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={selectedEvents.size === 0}
                onClick={() => setBulkDeleteOpen(true)}
                type="button"
              >
                <Trash2 aria-hidden="true" className="size-4" />
                Excluir selecionados
                {selectedEvents.size > 0 ? ` (${selectedEvents.size})` : ""}
              </button>
            </div>
          )}

          {loading ? (
            <div className="rounded-2xl border border-border/70 bg-card p-10 text-center text-sm text-muted-foreground">
              Carregando eventos...
            </div>
          ) : events.length === 0 ? (
            <EmptyState
              action={
                summary.events === 0 && !query.trim() ? (
                  <Button onClick={() => setFormOpen(true)}>
                    <Plus className="size-4" />
                    Criar evento
                  </Button>
                ) : null
              }
              description={
                summary.events === 0 && !query.trim()
                  ? "Crie seu primeiro evento e compartilhe o convite com seus convidados."
                  : "Tente buscar por outro nome de evento, cidade ou endereço."
              }
              icon={<Sparkles className="size-5" />}
              title={
                summary.events === 0 && !query.trim()
                  ? "Seu próximo evento começa aqui"
                  : "Nenhum evento encontrado"
              }
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => (
                <EventCard
                  event={event}
                  key={event._id}
                  onSelect={selectionMode ? setEventSelected : undefined}
                  selected={selectedEvents.has(event._id)}
                />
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

      <button
        aria-label="Criar evento"
        className="fixed right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 inline-flex h-14 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xl shadow-primary/25 transition hover:-translate-y-0.5 hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:right-8 sm:bottom-8"
        onClick={() => setFormOpen(true)}
        type="button"
      >
        <Plus aria-hidden="true" className="size-5" />
        <span>Criar evento</span>
      </button>

      {formOpen && (
        <EventFormDialog
          onOpenChange={setFormOpen}
          onSaved={refreshEvents}
          open={formOpen}
        />
      )}
      <AlertDialog onOpenChange={setBulkDeleteOpen} open={bulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir eventos selecionados?</AlertDialogTitle>
            <AlertDialogDescription>
              {selectedEvents.size} evento(s) e todos os respectivos convidados
              e pedidos serão removidos. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleting}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={bulkDeleting || selectedEvents.size === 0}
              onClick={(clickEvent) => {
                clickEvent.preventDefault();
                void deleteSelectedEvents();
              }}
            >
              {bulkDeleting ? "Excluindo..." : "Excluir eventos"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
