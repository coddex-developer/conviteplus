"use client";

import { ControlButton, ControlInput } from "@/components/ui/controls";
import Link from "next/link";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ManagedEvent } from "@/lib/event-management-types";
import { formatEventDate } from "@/lib/date-format";

export function EventCard({
  event,
  selected = false,
  onSelect,
}: {
  event: ManagedEvent;
  selected?: boolean;
  onSelect?: (eventId: string, selected: boolean) => void;
}) {
  const place = `${event.city}, ${event.state}`;

  const content = (
    <>
      <div
        aria-label={event.eventName}
        className="relative aspect-[1.8] overflow-hidden bg-muted bg-cover bg-center"
        role="img"
        style={{ backgroundImage: `url("${event.image}")` }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <span className="absolute top-4 left-4 rounded-full border border-white/30 bg-black/25 px-3 py-1 text-xs font-medium text-white backdrop-blur">
          {formatEventDate(event.dateOfEvent)}
        </span>
        <h2 className="absolute inset-x-5 bottom-4 line-clamp-2 font-heading text-xl font-semibold text-white sm:text-2xl">
          {event.eventName}
        </h2>
      </div>

      <div className="space-y-4 p-5">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <span aria-hidden="true" className="text-primary">⌖</span>
          <span className="truncate">{event.addressOfEvent}, {place}</span>
        </p>
        <div className="grid grid-cols-3 gap-2 border-t border-border/70 pt-4">
          <div>
            <p className="font-heading text-xl font-semibold">{event.stats.total}</p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">na lista</p>
          </div>
          <div>
            <p className="font-heading text-xl font-semibold text-app-success-ink">
              {event.stats.confirmedPeople}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">confirmados</p>
          </div>
          <div>
            <p className="font-heading text-xl font-semibold text-app-warning-ink">
              {event.stats.pending}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">pendentes</p>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border/70 px-5 py-3">
        <span className="text-xs font-medium text-primary transition group-hover:underline">
          {onSelect ? "Clique para selecionar" : "Ver convidados e estatísticas →"}
        </span>
        {event.published === false && (
          <Badge size="sm" tone="warning">
            Rascunho
          </Badge>
        )}
      </div>
    </>
  );

  return (
    <article
      className={`group relative overflow-hidden rounded-app-xl border border-app-line bg-app-surface shadow-app-xs transition duration-300 hover:-translate-y-1 hover:border-app-brand/30 hover:shadow-app-md ${
        selected ? "border-app-brand ring-2 ring-app-brand/25" : ""
      }`}
    >
      {onSelect && (
        <label className="absolute top-3 right-3 z-10 flex size-9 cursor-pointer items-center justify-center rounded-xl border border-white/50 bg-black/45 text-white shadow backdrop-blur-md">
          <span className="sr-only">Selecionar evento {event.eventName}</span>
          <ControlInput
            checked={selected}
            className="peer sr-only"
            onChange={(change) => onSelect(event._id, change.target.checked)}
            type="checkbox"
          />
          <span className="flex size-5 items-center justify-center rounded border border-white/80 bg-black/20 peer-checked:border-primary peer-checked:bg-primary">
            {selected && <Check aria-hidden="true" className="size-4" />}
          </span>
        </label>
      )}
      {onSelect ? (
        <ControlButton
          aria-label={`Selecionar evento ${event.eventName}`}
          aria-pressed={selected}
          className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-primary"
          onClick={() => onSelect(event._id, !selected)}
          type="button"
        >
          {content}
        </ControlButton>
      ) : (
        <Link
          aria-label={`Abrir detalhes do evento ${event.eventName}`}
          className="block"
          href={`/admin/eventos/${event._id}`}
        >
          {content}
        </Link>
      )}
    </article>
  );
}
