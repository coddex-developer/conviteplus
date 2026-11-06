"use client";

import Link from "next/link";
import { ManagedEvent } from "@/lib/event-management-types";
import { formatEventDate } from "@/lib/date-format";

export function EventCard({ event }: { event: ManagedEvent }) {
  const place = `${event.city}, ${event.state}`;

  return (
    <article className="group overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm shadow-primary/[0.03] transition duration-300 hover:-translate-y-1 hover:border-primary/20 hover:shadow-xl hover:shadow-primary/10">
      <Link
        aria-label={`Abrir detalhes do evento ${event.eventName}`}
        className="block"
        href={`/dashboard/events/${event._id}`}
      >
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
              <p className="font-heading text-xl font-semibold text-emerald-700">
                {event.stats.confirmedPeople}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">confirmados</p>
            </div>
            <div>
              <p className="font-heading text-xl font-semibold text-amber-700">
                {event.stats.pending}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">pendentes</p>
            </div>
          </div>
        </div>
        <div className="border-t border-border/70 px-5 py-3">
          <span className="text-xs font-medium text-primary transition group-hover:underline">
            Ver convidados e estatísticas →
          </span>
        </div>
      </Link>
    </article>
  );
}
