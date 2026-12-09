"use client";

import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { AppPage } from "@/components/ui/app-surfaces";
import { organizerListHref, type OrganizerListQuery } from "@/features/events/domain/organizer-list-query";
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
  nextCursor,
}: {
  events: EventItem[];
  filters: OrganizerListQuery;
  total: number;
  nextCursor: string | null;
}) {
  const router = useRouter();
  const { archived } = filters;
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const visible = events;
  const selectable = visible.filter(event => !event.ticketingMode);
  const filtered = Boolean(filters.q || filters.etapa !== "todos" || filters.modalidade !== "todos");
  const returnHref = organizerListHref(filters);

  function toggle(id: string, checked: boolean) {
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
    <AppPage as="section" className="space-y-6">
      <PageHeader
        eyebrow="Central de eventos"
        title="Meus eventos"
        description="Encontre, publique e gerencie todas as suas celebrações."
        actions={<Link href="/organizador/eventos/novo" className={buttonVariants({ className: "min-h-11 px-4" })}>
          <Plus aria-hidden="true" /> Novo evento
        </Link>}
      />

      <nav aria-label="Estado dos eventos" className="flex flex-wrap gap-2">
        <Link href={organizerListHref(filters, { archived: false, before: undefined })} aria-current={!archived ? "page" : undefined}
          className={buttonVariants({ variant: archived ? "outline" : "secondary" })}>Ativos</Link>
        <Link href={organizerListHref(filters, { archived: true, before: undefined })} aria-current={archived ? "page" : undefined}
          className={buttonVariants({ variant: archived ? "secondary" : "outline" })}>Arquivados</Link>
      </nav>

      <form action="/organizador/eventos" className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto]" role="search" aria-label="Buscar eventos">
        {archived && <ControlInput type="hidden" name="arquivados" value="1" />}
        <label className="grid gap-1.5 text-sm font-medium">Nome, cidade ou endereço
          <ControlInput type="search" name="q" defaultValue={filters.q} maxLength={100} placeholder="Buscar em todos os eventos" />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">Quando e situação
          <ControlSelect name="etapa" defaultValue={filters.etapa}>
            <option value="todos">Todos</option><option value="proximos">Próximos eventos</option><option value="rascunhos">Rascunhos</option><option value="anteriores">Eventos anteriores</option>
          </ControlSelect>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">Modalidade
          <ControlSelect name="modalidade" defaultValue={filters.modalidade}>
            <option value="todos">Todas</option><option value="convite">Convite digital</option><option value="ingressos">Com ingressos</option>
          </ControlSelect>
        </label>
        <Button type="submit" className="min-h-11"><Search aria-hidden="true" />Buscar</Button>
      </form>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-app-ink-muted" role="status">{total} {total === 1 ? "evento encontrado" : "eventos encontrados"} · {events.length} nesta página{filters.before ? " · página seguinte" : ""}</p>
        <div className="flex flex-wrap gap-2">
          {filtered && <Link href={archived ? "/organizador/eventos?arquivados=1" : "/organizador/eventos"} className={buttonVariants({ variant: "ghost" })}>Limpar filtros</Link>}
          {selectable.length > 0 && <Button type="button" variant="ghost" onClick={selectionMode ? cancelSelection : () => setSelectionMode(true)}>
            {selectionMode ? <X aria-hidden="true" /> : <Trash2 aria-hidden="true" />}{selectionMode ? "Cancelar seleção" : "Selecionar para excluir"}
          </Button>}
        </div>
      </div>

      {selectionMode && selectable.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.25rem] border border-app-brand/20 bg-app-brand-soft/50 px-4 py-3">
          <ControlButton type="button" onClick={() => toggleVisible(!allVisibleSelected)}
            className="flex items-center gap-2 text-sm font-semibold">
            <span className={`grid size-5 place-items-center rounded border ${allVisibleSelected ? "border-app-brand bg-app-brand text-app-brand-fg" : "border-app-line-strong bg-app-surface"}`}>
              {allVisibleSelected && <Check className="size-3.5" />}
            </span>
            {allVisibleSelected ? "Desmarcar página" : "Selecionar convites desta página"}
          </ControlButton>
          <span className="text-sm text-app-ink-muted">{selected.size} selecionado(s)</span>
          <Button type="button" variant="destructive" disabled={selected.size === 0} onClick={() => setDeleteOpen(true)}>
            <Trash2 /> Excluir selecionados
          </Button>
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState icon={<Search />} title={filtered ? "Nenhum evento encontrado" : archived ? "Nenhum evento arquivado" : "Seu primeiro evento começa aqui"}
          description={filtered ? "A busca inclui todos os seus eventos. Ajuste os filtros para ver outros resultados." : archived ? "Os eventos arquivados poderão ser consultados e restaurados aqui." : "Crie um rascunho, prepare os detalhes e publique quando estiver pronto."}
          action={!filtered && !archived && <Link href="/organizador/eventos/novo" className={buttonVariants({})}><Plus />Criar evento</Link>} />
      ) : (
        <OrganizerEventList events={visible} returnHref={returnHref} selectionMode={selectionMode} selectedIds={selected} onSelect={toggle} />
      )}

      {(nextCursor || filters.before) && <nav aria-label="Paginação dos eventos" className="flex flex-wrap gap-3">
        {filters.before && <Link href={organizerListHref(filters, { before: undefined })} className={buttonVariants({ variant: "outline" })}>Primeira página</Link>}
        {nextCursor && <Link href={organizerListHref(filters, { before: nextCursor })} className={buttonVariants({ variant: "outline" })}>Próxima página</Link>}
      </nav>}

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
