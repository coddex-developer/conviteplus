"use client";

import { useMemo, useState } from "react";
import { ManagedGuest, GuestStatus } from "@/lib/event-management-types";

const labels: Record<GuestStatus, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  maybe: "Talvez",
  declined: "Não vai",
};

const badgeStyles: Record<GuestStatus, string> = {
  pending: "bg-amber-500/10 text-amber-800",
  confirmed: "bg-emerald-500/10 text-emerald-800",
  maybe: "bg-violet-500/10 text-violet-800",
  declined: "bg-muted text-muted-foreground",
};

const filters: { value: GuestStatus | "all"; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "pending", label: "Pendentes" },
  { value: "confirmed", label: "Confirmados" },
  { value: "maybe", label: "Talvez" },
  { value: "declined", label: "Não vão" },
];

export function GuestList({ guests }: { guests: ManagedGuest[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<GuestStatus | "all">("all");

  const visibleGuests = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
    return guests.filter((guest) => {
      const matchesStatus = filter === "all" || guest.status === filter;
      const matchesQuery =
        !normalizedQuery ||
        guest.name.toLocaleLowerCase("pt-BR").includes(normalizedQuery) ||
        guest.phone.includes(normalizedQuery);
      return matchesStatus && matchesQuery;
    });
  }, [filter, guests, query]);

  return (
    <section className="overflow-hidden rounded-2xl border border-border/70 bg-card">
      <div className="flex flex-col gap-4 border-b border-border/70 p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-heading text-xl font-semibold">Lista de convidados</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {guests.length} {guests.length === 1 ? "pessoa cadastrada" : "pessoas cadastradas"}
            </p>
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-lg text-muted-foreground">
              ⌕
            </span>
            <span className="sr-only">Buscar convidado</span>
            <input
              className="h-10 w-full rounded-xl border border-border/80 bg-background pl-10 pr-3 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary/10"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar nome ou telefone..."
              type="search"
              value={query}
            />
          </label>
        </div>

        <div aria-label="Filtrar convidados por status" className="flex gap-2 overflow-x-auto pb-1">
          {filters.map((item) => (
            <button
              aria-pressed={filter === item.value}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                filter === item.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              }`}
              key={item.value}
              onClick={() => setFilter(item.value)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {visibleGuests.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="font-medium">Nenhum convidado nesta lista</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ajuste o filtro ou adicione um convidado manualmente.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border/70">
          {visibleGuests.map((guest) => (
            <article
              className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              key={guest._id}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 font-heading text-sm font-semibold text-primary">
                  {guest.name.trim().charAt(0).toLocaleUpperCase("pt-BR")}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{guest.name}</p>
                  {guest.phone ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">{guest.phone}</p>
                  ) : (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Confirmado na lista anterior
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-3 pl-[52px] sm:pl-0">
                {guest.status === "confirmed" && guest.companionCount > 0 && (
                  <span className="text-xs text-muted-foreground">
                    +{guest.companionCount} acompanhante{guest.companionCount === 1 ? "" : "s"}
                  </span>
                )}
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${badgeStyles[guest.status]}`}>
                  {labels[guest.status]}
                </span>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
