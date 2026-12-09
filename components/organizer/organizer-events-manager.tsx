"use client";

import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import "./organizer-events-toolbar.css";
import { Check, LayoutGrid, Mail, Plus, Search, SlidersHorizontal, Ticket, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NumberedPagination } from "@/components/ui/numbered-pagination";
import { AppPage } from "@/components/ui/app-surfaces";
import { organizerListHref, type OrganizerListQuery } from "@/features/events/domain/organizer-list-query";
import { canSelectEventForDeletion } from "@/features/events/domain/event-deletion";
import { OrganizerEventList } from "@/components/organizer/organizer-event-list";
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

type EventItem = {
  _id: unknown;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  image: string;
  published?: boolean;
  ticketingMode?: boolean;
  canDeleteTicketDraft?: boolean;
  archivedAt?: Date | null;
  stats?: {
    total: number;
    confirmedPeople: number;
    pending: number;
  };
};

export function OrganizerEventsManager({
  events,
  filters,
  total,
  page,
  pageSize,
}: {
  events: EventItem[];
  filters: OrganizerListQuery;
  total: number;
  page: number;
  pageSize: number;
}) {
  const router = useRouter();
  const { archived } = filters;
  const [selectionMode, setSelectionMode] = useState(false);
  const [compact, setCompact] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [search, setSearch] = useState(filters.q);
  const sentinel = useRef<HTMLDivElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!sentinel.current) return;
    const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting && entry.boundingClientRect.top < 66), { rootMargin: "-66px 0px 0px 0px", threshold: 0 });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { if (searchOpen) searchInput.current?.focus({ preventScroll: true }); }, [searchOpen]);
  const searchVisible = !compact || searchOpen;
  const changeFilters = (change: Partial<OrganizerListQuery>) => organizerListHref(filters, { ...change, page: 1, before: undefined });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const visible = events;
  const selectable = visible.filter(canSelectEventForDeletion);
  const filtered = Boolean(filters.q || filters.etapa !== "todos" || filters.modalidade !== "todos");
  const returnHref = organizerListHref(filters);

  function toggle(id: string, checked: boolean) {
    if (!selectable.some(event => String(event._id) === id)) return;
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleVisible(checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      selectable.forEach((event) => {
        const id = String(event._id);
        if (checked) next.add(id);
        else next.delete(id);
      });
      return next;
    });
  }

  function cancelSelection() {
    setSelected(new Set());
    setSelectionMode(false);
  }

  async function deleteSelected() {
    if (selected.size === 0) return;
    setDeleting(true);
    try {
      const response = await fetch("/api/organizador/eventos", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [...selected] }),
      });
      const result = await response.json() as { message?: string; deletedCount?: number };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível excluir os eventos.");
      toast.success(result.deletedCount === 1 ? "Evento excluído" : `${result.deletedCount ?? 0} eventos excluídos`);
      setDeleteOpen(false);
      cancelSelection();
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir os eventos.");
    } finally {
      setDeleting(false);
    }
  }

  const allVisibleSelected = selectable.length > 0 && selectable.every((event) => selected.has(String(event._id)));

  return (
    <AppPage as="section" className="min-w-0 space-y-4 pb-32 sm:space-y-5">
      <header><h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">Meus eventos</h1><p className="mt-1 text-sm text-app-ink-muted">Encontre e gerencie suas celebrações.</p></header>
      <div ref={sentinel} aria-hidden="true" className="h-px" />
      <div data-events-toolbar data-compact={compact} data-search-visible={searchVisible} className="cp-events-toolbar sticky top-[65px] z-30 -mx-1 rounded-b-xl bg-app-canvas px-1 pb-2 pt-1">
        <div className="cp-events-toolbar-row">
          <nav aria-label="Tipo de evento" className="grid min-w-0 grid-cols-3 gap-1 rounded-xl border border-app-line bg-app-surface p-1">
            {([{id:"todos",label:"Todos",icon:LayoutGrid},{id:"convite",label:"Convites",icon:Mail},{id:"ingressos",label:"Ingressos",icon:Ticket}] as const).map(({id,label,icon:Icon}) => <Link key={id} href={changeFilters({modalidade:id})} aria-current={filters.modalidade===id ? "page" : undefined} className={`cp-events-category flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 text-[11px] font-semibold leading-tight sm:flex-row sm:gap-1 sm:px-3 sm:text-sm ${filters.modalidade===id ? "bg-app-brand text-app-brand-fg" : "text-app-ink-muted hover:bg-app-surface-muted"}`}><Icon aria-hidden="true" className="size-4 shrink-0" /><span>{label}</span></Link>)}
          </nav>
          <div className="cp-events-toolbar-actions" inert={!compact} aria-hidden={!compact}>
            <div className="cp-events-toolbar-actions-inner">
              <ControlButton type="button" aria-label={searchOpen ? "Fechar busca" : "Abrir busca de eventos"} aria-expanded={searchOpen} onClick={() => setSearchOpen(open => !open)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-app-line bg-app-surface text-app-brand-ink">{searchOpen ? <X className="size-4" aria-hidden="true" /> : <Search className="size-4" aria-hidden="true" />}</ControlButton>
              <ControlButton type="button" aria-label="Filtros" onClick={() => setFilterOpen(true)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-app-line bg-app-surface text-app-brand-ink"><SlidersHorizontal className="size-4" aria-hidden="true" /></ControlButton>
            </div>
          </div>
        </div>
        <div className="cp-events-toolbar-search" inert={!searchVisible} aria-hidden={!searchVisible}>
          <div className="cp-events-toolbar-search-inner">
            <form role="search" aria-label="Buscar eventos" onSubmit={event => { event.preventDefault(); setSearchOpen(false); router.push(changeFilters({q:search.trim().slice(0,100)})); }} className="flex min-w-0 items-center gap-2">
              <div className="relative min-w-0 flex-1"><ControlInput ref={searchInput} aria-label="Nome, cidade ou endereço" type="search" name="q" value={search} onFocus={() => { if (compact) setSearchOpen(true); }} onChange={event => setSearch(event.target.value)} maxLength={100} placeholder="Buscar evento..." className="cp-events-search-input w-full" /><Search aria-hidden="true" focusable="false" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-app-ink-muted" /></div>
              <ControlButton type="submit" aria-label="Buscar" className="ml-2 grid size-11 shrink-0 place-items-center rounded-xl border border-app-line bg-app-surface text-app-brand-ink hover:bg-app-brand-soft"><Search className="size-4" aria-hidden="true" /></ControlButton>
              <div className="cp-events-expanded-filter" inert={compact} aria-hidden={compact}><ControlButton type="button" aria-label="Filtros" onClick={() => setFilterOpen(true)} className="cp-events-filter-button inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-app-line bg-app-surface px-3 text-sm font-medium text-app-brand-ink hover:bg-app-brand-soft"><SlidersHorizontal className="size-4 shrink-0" aria-hidden="true" /><span className="hidden min-[375px]:inline">Filtros</span></ControlButton></div>
            </form>
          </div>
        </div>
      </div>
      <Dialog open={filterOpen} onOpenChange={setFilterOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Filtros</DialogTitle><DialogDescription>Refine os resultados da lista de eventos.</DialogDescription></DialogHeader>
          <form className="grid gap-4" onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); const etapa = String(data.get("etapa")) as OrganizerListQuery["etapa"]; setFilterOpen(false); router.push(changeFilters({archived:data.get("arquivados")==="1",etapa})); }}>
            <label className="grid gap-1.5 text-sm font-semibold">Estado<ControlSelect name="arquivados" defaultValue={archived ? "1" : "0"}><option value="0">Ativos</option><option value="1">Arquivados</option></ControlSelect></label>
            <label className="grid gap-1.5 text-sm font-semibold">Quando e situação<ControlSelect name="etapa" defaultValue={filters.etapa}><option value="todos">Todos</option><option value="proximos">Próximos eventos</option><option value="rascunhos">Rascunhos</option><option value="anteriores">Eventos anteriores</option></ControlSelect></label>
            <Button type="submit">Aplicar filtros</Button>
            <Button type="button" variant="outline" onClick={() => { setFilterOpen(false); router.push(changeFilters({archived:false,etapa:"todos",q:""})); }}>Limpar filtros</Button>
          </form>
        </DialogContent>
      </Dialog>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-app-ink-muted sm:text-sm" role="status">{total} {total === 1 ? "evento encontrado" : "eventos encontrados"}{archived ? " · Arquivados" : ""}</p>
        {selectable.length > 0 && !selectionMode && <Button type="button" variant="ghost" onClick={() => setSelectionMode(true)}><Check aria-hidden="true" />Selecionar</Button>}
      </div>
      {(filtered || archived) && <div className="flex flex-wrap items-center gap-2 text-xs text-app-ink-muted">{filters.etapa !== "todos" && <span className="rounded-lg bg-app-brand-soft px-2 py-1 text-app-brand-ink">{({proximos:"Próximos",rascunhos:"Rascunhos",anteriores:"Anteriores"} as const)[filters.etapa]}</span>}{filters.q && <span className="min-w-0 break-all">Busca: {filters.q}</span>}<Link href={changeFilters({archived:false,etapa:"todos",q:"",modalidade:"todos"})} className="font-semibold text-app-brand-ink underline">Limpar filtros</Link></div>}
      {selectionMode && selectable.length > 0 ? <div className="fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg space-y-2 rounded-2xl border border-app-line bg-app-surface p-3 shadow-app-lg lg:bottom-5">
        <div className="flex flex-wrap items-center justify-between gap-1"><ControlButton type="button" onClick={() => toggleVisible(!allVisibleSelected)} className="flex min-h-10 items-center gap-2 text-xs font-semibold"><span className={`grid size-5 place-items-center rounded border ${allVisibleSelected ? "border-app-brand bg-app-brand text-app-brand-fg" : "border-app-line-strong"}`}>{allVisibleSelected && <Check className="size-3.5" />}</span>{allVisibleSelected ? "Desmarcar página" : "Selecionar página"}</ControlButton><span className="text-xs text-app-ink-muted">{selected.size} selecionado(s)</span></div>
        <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={cancelSelection} type="button">Cancelar</Button><Button type="button" variant="destructive" disabled={selected.size===0} onClick={() => setDeleteOpen(true)}><Trash2 aria-hidden="true" />Excluir</Button></div>
      </div> : <Link href="/organizador/eventos/novo" aria-label="Novo evento" className="fixed right-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-app-brand px-4 font-semibold text-app-brand-fg shadow-app-lg hover:bg-app-brand-strong sm:right-6 lg:bottom-6"><Plus aria-hidden="true" className="size-5" />Novo evento</Link>}
      {visible.length === 0 ? (
        <EmptyState icon={<Search />} title={filtered ? "Nenhum evento encontrado" : archived ? "Nenhum evento arquivado" : "Seu primeiro evento começa aqui"}
          description={filtered ? "A busca inclui todos os seus eventos. Ajuste os filtros para ver outros resultados." : archived ? "Os eventos arquivados poderão ser consultados e restaurados aqui." : "Crie um rascunho, prepare os detalhes e publique quando estiver pronto."}
          action={!filtered && !archived && <Link href="/organizador/eventos/novo" className={buttonVariants({})}><Plus />Criar evento</Link>} />
      ) : (
        <OrganizerEventList events={visible} compact returnHref={returnHref} selectionMode={selectionMode} selectedIds={selected} onSelect={toggle} />
      )}

      <NumberedPagination page={page} pageSize={pageSize} total={total} count={events.length} href={n => organizerListHref(filters,{page:n,before:undefined})} label="eventos" />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {selected.size === 1 ? "este evento" : "os eventos selecionados"}?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação remove permanentemente os eventos e seus dados relacionados. Ela não poderá ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={deleting} onClick={(event) => { event.preventDefault(); void deleteSelected(); }}>
              {deleting ? "Excluindo…" : "Excluir permanentemente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppPage>
  );
}
