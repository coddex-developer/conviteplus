import { CalendarDays, Clock3, UserRoundCheck, UserRoundX } from "lucide-react";
import type { EventStats } from "@/lib/event-management-types";

// Presentational summary only. Fetches, permissions and mutations stay in the parent.
export function EventAttendanceSummary({ stats }: { stats: EventStats }) {
  const statCards = [
      {
        label: "Confirmados",
        value: stats.confirmedPeople,
        detail: `${stats.confirmed} confirmações`,
        icon: UserRoundCheck,
        color: "text-app-success-ink",
        surface: "bg-app-success/10",
      },
      {
        label: "Pendentes",
        value: stats.pending,
        detail: "Aguardando resposta",
        icon: Clock3,
        color: "text-app-warning-ink",
        surface: "bg-app-warning/10",
      },
      {
        label: "Talvez",
        value: stats.maybe,
        detail: "Ainda decidindo",
        icon: CalendarDays,
        color: "text-app-brand-ink",
        surface: "bg-app-brand/10",
      },
      {
        label: "Não vão",
        value: stats.declined,
        detail: "Respostas recebidas",
        icon: UserRoundX,
        color: "text-muted-foreground",
        surface: "bg-muted",
      },
  ];

  return (
        <section aria-labelledby="attendance-heading" className="mt-8">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">
                Acompanhamento
              </p>
              <h2
                className="mt-1 font-heading text-xl font-semibold sm:text-2xl"
                id="attendance-heading"
              >
                Presenças
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statCards.map((stat) => {
              const Icon = stat.icon;
              return (
                <article
                  aria-label={`${stat.label}: ${stat.value}. ${stat.detail}`}
                  className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm shadow-primary/[0.03] sm:p-5"
                  key={stat.label}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
                      {stat.label}
                    </p>
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${stat.surface} ${stat.color}`}>
                      <Icon aria-hidden="true" className="size-[18px]" />
                    </span>
                  </div>
                  <p className={`mt-3 font-heading text-3xl font-semibold tracking-tight ${stat.color}`}>
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {stat.detail}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

  );
}
