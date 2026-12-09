import { ControlButton } from "@/components/ui/controls";
import Link from "next/link";
import { CalendarDays, Check, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { canSelectEventForDeletion } from "@/features/events/domain/event-deletion";
import { formatEventDate } from "@/lib/date-format";

type EventListItem = {
  _id: unknown;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  city: string;
  state: string;
  image?: string;
  addressOfEvent?: string;
  published?: boolean;
  ticketingMode?: boolean;
  canDeleteTicketDraft?: boolean;
  archivedAt?: Date | null;
  stats?: { total: number; confirmedPeople: number; pending: number };
};

export function OrganizerEventList({
  events,
  selectionMode = false,
  selectedIds,
  onSelect,
  returnHref,
  compact = false,
}: {
  events: EventListItem[];
  returnHref?: string;
  compact?: boolean;
  selectionMode?: boolean;
  selectedIds?: Set<string>;
  onSelect?: (id: string, selected: boolean) => void;
}) {
  if (events.length === 0) {
    return <EmptyState icon={<CalendarDays />} title="Nenhum evento nesta lista" description="Seus eventos aparecerão aqui conforme forem criados." />;
  }
  if (compact) return <ul className="grid gap-3 lg:grid-cols-2">
    {events.map(event => {
      const id=String(event._id), selected=selectedIds?.has(id) ?? false;
      const style = `group flex min-h-24 w-full min-w-0 items-center gap-3 rounded-2xl border bg-app-surface p-3 text-left shadow-app-xs hover:border-app-brand/40 ${selected ? "border-app-brand ring-2 ring-app-brand/25" : "border-app-line"}`;
      const status = event.archivedAt ? "Arquivado" : event.published !== false ? "Publicado" : "Rascunho";
      const content = <>
        <div className="grid size-[4.5rem] shrink-0 place-items-center rounded-xl bg-app-brand-soft bg-cover bg-center text-app-brand-ink" aria-hidden="true" style={event.image ? { backgroundImage: `url("${event.image}")` } : undefined}>{!event.image && <CalendarDays className="size-7" />}</div>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="break-words font-heading text-sm font-semibold sm:text-base">{event.eventName}</h3>
          <p className="flex flex-wrap items-center gap-1 text-xs text-app-ink-muted"><CalendarDays aria-hidden="true" className="size-3.5 shrink-0" />{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}</p>
          <div className="flex flex-wrap items-center gap-1.5"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${event.archivedAt ? "bg-app-surface-muted text-app-ink-muted" : event.published !== false ? "bg-app-success-soft text-app-success-ink" : "bg-app-warning-soft text-app-warning-ink"}`}>{status}</span><span className="text-xs text-app-ink-muted">{event.ticketingMode ? "Ingresso" : "Convite"} · {event.stats?.confirmedPeople ?? 0} {event.ticketingMode ? "emitidos" : "confirmados"}</span></div>
          {selectionMode && !canSelectEventForDeletion(event) && <p className="text-xs text-app-ink-muted">Gerencie ingressos no evento</p>}
        </div>
        {selectionMode ? <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded border ${selected ? "border-app-brand bg-app-brand text-app-brand-fg" : "border-app-line-strong"}`}>{selected && <Check className="size-3.5" />}</span> : <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-brand-ink" />}
      </>;
      return <li key={id} className="min-w-0">{selectionMode ? <ControlButton type="button" aria-pressed={selected} aria-label={`${selected ? "Desmarcar" : "Selecionar"} evento ${event.eventName}`} disabled={!canSelectEventForDeletion(event)} onClick={() => onSelect?.(id,!selected)} className={style}>{content}</ControlButton> : <Link href={`/organizador/eventos/${id}${returnHref ? `?retorno=${encodeURIComponent(returnHref)}` : ""}`} className={style}>{content}</Link>}</li>;
    })}
  </ul>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {events.map((event) => {
        const id = String(event._id);
        const selected = selectedIds?.has(id) ?? false;
        const content = (
          <>
            <div className="relative aspect-[2.4] overflow-hidden bg-app-brand-soft bg-cover bg-center"
              style={event.image ? { backgroundImage: `linear-gradient(0deg, rgb(15 23 42 / 68%), transparent 70%), url("${event.image}")` } : undefined}
              aria-label={event.eventName} role="img">
              {!event.image && <span className="absolute inset-0 grid place-items-center text-app-brand-ink"><CalendarDays className="size-8" /></span>}
              <span className="absolute top-3 left-3 rounded-full border border-app-line bg-app-surface px-2.5 py-1 text-xs font-medium text-app-ink">
                {formatEventDate(event.dateOfEvent)}
              </span>
            </div>
            <div className="space-y-3 p-4">
              <h2 className="line-clamp-2 font-heading text-lg font-semibold text-app-ink sm:text-xl">{event.eventName}</h2>
              <p className="truncate text-sm text-app-ink-muted">{event.addressOfEvent ? `${event.addressOfEvent}, ` : ""}{event.city}, {event.state}</p>
              <div className="grid grid-cols-3 gap-2 border-t border-app-line pt-3">
                <div><p className="font-heading text-xl font-semibold">{event.stats?.total ?? 0}</p><p className="text-[11px] text-app-ink-muted">{event.ticketingMode ? "inscrições" : "na lista"}</p></div>
                <div><p className="font-heading text-xl font-semibold text-app-success-ink">{event.stats?.confirmedPeople ?? 0}</p><p className="text-[11px] text-app-ink-muted">{event.ticketingMode ? "emitidos" : "confirmados"}</p></div>
                <div><p className="font-heading text-xl font-semibold text-app-warning-ink">{event.stats?.pending ?? 0}</p><p className="text-[11px] text-app-ink-muted">{event.ticketingMode ? "reservados" : "pendentes"}</p></div>
              </div>
              <div className="flex items-center justify-between border-t border-app-line pt-3">
                <span className="text-xs font-semibold text-app-brand-ink">{selectionMode ? (!canSelectEventForDeletion(event) ? "Ingressos: gerencie no evento" : "Selecionar evento") : "Abrir evento"}</span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${event.archivedAt ? "bg-app-surface-muted text-app-ink-muted" : event.published !== false ? "bg-app-success-soft text-app-success-ink" : "bg-app-warning-soft text-app-warning-ink"}`}>
                  {event.archivedAt ? "Arquivado" : event.published !== false ? "Publicado" : "Rascunho"}
                </span>
              </div>
            </div>
          </>
        );
        return (
          <li key={id} className={`group relative overflow-hidden rounded-[1.25rem] border bg-app-surface shadow-app-xs transition duration-300 hover:-translate-y-1 hover:border-app-brand/30 hover:shadow-app-md ${selected ? "border-app-brand ring-2 ring-app-brand/25" : "border-app-line"}`}>
            {selectionMode ? (
              <ControlButton type="button" aria-pressed={selected} aria-label={`${selected ? "Desmarcar" : "Selecionar"} evento ${event.eventName}`}
                disabled={!canSelectEventForDeletion(event)} onClick={() => onSelect?.(id, !selected)} className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-app-ring">
                {selected && <span className="absolute top-3 right-3 z-10 grid size-9 place-items-center rounded-full bg-app-brand text-app-brand-fg shadow-app-md"><Check className="size-5" /></span>}
                {content}
              </ControlButton>
            ) : (
              <Link href={`/organizador/eventos/${id}${returnHref ? `?retorno=${encodeURIComponent(returnHref)}` : ""}`} className="block focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-app-ring">
                {content}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
