import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { formatEventDate } from "@/lib/date-format";

type EventListItem = {
  _id: unknown;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  city: string;
  state: string;
  published?: boolean;
  archivedAt?: Date | null;
};

export function OrganizerEventList({ events }: { events: EventListItem[] }) {
  if (events.length === 0) {
    return <EmptyState icon={<CalendarDays />} title="Nenhum evento nesta lista" description="Seus eventos aparecerão aqui conforme forem criados." />;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => {
        const id = String(event._id);
        return (
          <li key={id} className="cp-interactive group rounded-[1.25rem] border border-app-line bg-app-surface shadow-app-xs">
            <Link href={`/organizador/eventos/${id}`}
              className="flex min-h-36 flex-col justify-between gap-5 rounded-[1.25rem] p-5 focus-visible:outline-2 focus-visible:outline-app-ring">
              <span className="flex items-start justify-between gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-app-brand-soft text-app-brand-ink">
                  <CalendarDays size={19} aria-hidden="true" />
                </span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${event.archivedAt ? "bg-app-surface-muted text-app-ink-muted" : event.published !== false ? "bg-app-success-soft text-app-success-ink" : "bg-app-warning-soft text-app-warning-ink"}`}>
                  {event.archivedAt ? "Arquivado" : event.published !== false ? "Publicado" : "Rascunho"}
                </span>
              </span>
              <span className="min-w-0">
                <span className="block truncate font-heading text-lg font-semibold">{event.eventName}</span>
                <span className="mt-1 block text-sm leading-6 text-app-ink-muted">{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}<br />{event.city}, {event.state}</span>
              </span>
              <span className="flex items-center justify-end text-xs font-semibold text-app-brand-ink opacity-0 transition group-hover:opacity-100">
                Abrir evento <ChevronRight aria-hidden="true" className="ml-1 size-4" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
