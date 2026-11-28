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
    <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
      {events.map((event) => {
        const id = String(event._id);
        return (
          <li key={id}>
            <Link href={`/organizador/eventos/${id}`}
              className="flex min-h-24 items-center gap-3 rounded-app-lg px-4 py-4 hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-app-ring sm:gap-5 sm:px-5">
              <span className="hidden size-11 shrink-0 place-items-center rounded-app-md bg-app-brand-soft text-app-brand-ink sm:grid">
                <CalendarDays size={19} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-heading font-semibold">{event.eventName}</span>
                <span className="mt-1 block text-sm text-app-ink-muted">{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent} · {event.city}, {event.state}</span>
              </span>
              <span className="rounded-full bg-app-surface-muted px-2.5 py-1 text-xs font-medium text-app-ink-muted">
                {event.archivedAt ? "Arquivado" : event.published !== false ? "Publicado" : "Rascunho"}
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
