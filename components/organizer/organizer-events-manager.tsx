"use client";

import { ControlButton, ControlInput } from "@/components/ui/controls";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Plus, Search, Settings2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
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
  archivedAt?: Date | null;
  stats?: {
    total: number;
    confirmedPeople: number;
    pending: number;
  };
};

export function OrganizerEventsManager({
  events,
  archived,
  nextCursor,
}: {
  events: EventItem[];
  archived: boolean;
  nextCursor: string | null;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const normalized = query.trim().toLowerCase();
  const visible = normalized
    ? events.filter((event) => [event.eventName, event.addressOfEvent, event.city, event.state]
        .some((value) => value?.toLowerCase().includes(normalized)))
    : events;
  const publishedCount = events.filter((event) => event.published !== false).length;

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
      visible.forEach((event) => {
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

  const allVisibleSelected = visible.length > 0 && visible.every((event) => selected.has(String(event._id)));

  return (
    <section className="space-y-6">
      <PageHeader
        eyebrow="Central de eventos"
        title="Meus eventos"
        description="Encontre, publique e gerencie todas as suas celebrações."
        actions={<Link href="/organizador/eventos/novo" className={buttonVariants({ className: "min-h-11 px-4" })}>
          <Plus aria-hidden="true" /> Novo evento
        </Link>}
      />

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Eventos desta lista" value={events.length} hint={archived ? "Eventos arquivados" : "Eventos ativos"} />
        <Stat label="Publicados" value={publishedCount} hint="Visíveis aos convidados" />
        <Stat label="Rascunhos" value={events.length - publishedCount} hint="Ainda não publicados" className="col-span-2 sm:col-span-1" />
      </dl>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Estado dos eventos" className="flex w-fit rounded-full border border-app-line bg-app-surface p-1">
          <Link href="/organizador/eventos" aria-current={!archived ? "page" : undefined}
            className={buttonVariants({ variant: archived ? "ghost" : "secondary", className: "min-h-9 px-4" })}>Ativos</Link>
          <Link href="/organizador/eventos?arquivados=1" aria-current={archived ? "page" : undefined}
            className={buttonVariants({ variant: archived ? "secondary" : "ghost", className: "min-h-9 px-4" })}>Arquivados</Link>
        </nav>

        <div className="flex items-center gap-2">
          {!selectionMode ? (
            <div className="relative">
              <Button type="button" variant="outline" size="icon" aria-label="Ações dos eventos"
                aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
                <Settings2 />
              </Button>
              {menuOpen && (
                <div className="cp-popover-enter absolute right-0 top-full z-30 mt-2 w-56 rounded-[1.25rem] border border-app-line bg-app-surface p-1.5 shadow-app-lg">
                  <ControlButton type="button" onClick={() => { setSelectionMode(true); setMenuOpen(false); }}
                    className="flex min-h-11 w-full items-center gap-3 rounded-app-lg px-3 text-left text-sm font-medium text-app-danger-ink transition hover:bg-app-danger-soft">
                    <Trash2 className="size-4" /> Excluir eventos
                  </ControlButton>
                </div>
              )}
            </div>
          ) : (
            <Button type="button" variant="outline" size="icon" aria-label="Cancelar seleção" onClick={cancelSelection}><X /></Button>
          )}
          <label className="relative min-w-0 flex-1 sm:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-app-ink-muted" />
            <span className="sr-only">Buscar eventos</span>
            <ControlInput type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar evento, cidade ou endereço..."
              className="h-11 w-full rounded-full border border-app-line-strong bg-app-surface pl-10 pr-4 text-sm shadow-app-xs outline-none transition placeholder:text-app-ink-muted/70 focus:border-app-brand focus:ring-4 focus:ring-app-brand/10" />
          </label>
        </div>
      </div>

      {selectionMode && visible.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.25rem] border border-app-brand/20 bg-app-brand-soft/50 px-4 py-3">
          <ControlButton type="button" onClick={() => toggleVisible(!allVisibleSelected)}
            className="flex items-center gap-2 text-sm font-semibold">
            <span className={`grid size-5 place-items-center rounded border ${allVisibleSelected ? "border-app-brand bg-app-brand text-app-brand-fg" : "border-app-line-strong bg-app-surface"}`}>
              {allVisibleSelected && <Check className="size-3.5" />}
            </span>
            {allVisibleSelected ? "Desmarcar página" : "Selecionar todos desta página"}
          </ControlButton>
          <span className="text-sm text-app-ink-muted">{selected.size} selecionado(s)</span>
          <Button type="button" variant="destructive" disabled={selected.size === 0} onClick={() => setDeleteOpen(true)}>
            <Trash2 /> Excluir selecionados
          </Button>
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState icon={<Search />} title={query ? "Nenhum evento encontrado" : "Nenhum evento nesta lista"}
          description={query ? "Tente buscar por outro nome, cidade ou endereço." : "Crie seu primeiro evento para começar."}
          action={!query && <Link href="/organizador/eventos/novo" className={buttonVariants({})}><Plus />Criar evento</Link>} />
      ) : (
        <OrganizerEventList events={visible} selectionMode={selectionMode} selectedIds={selected} onSelect={toggle} />
      )}

      {(nextCursor || archived) && (
        <div className="flex flex-wrap gap-3">
          {nextCursor && <Link href={`/organizador/eventos?${archived ? "arquivados=1&" : ""}antes=${nextCursor}`}
            className={buttonVariants({ variant: "outline" })}>Próxima página</Link>}
          {archived && <Link href="/organizador/eventos" className="text-sm underline underline-offset-4">Voltar aos eventos ativos</Link>}
        </div>
      )}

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
    </section>
  );
}
