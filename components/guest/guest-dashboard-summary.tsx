import Link from "next/link";
import { CalendarDays, CheckCircle2, ChevronRight, Clock3 } from "lucide-react";

// Counts are computed by the dashboard; this component only presents the summary.
export function GuestDashboardSummary({ received, confirmed, pending }: {
  received: number;
  confirmed: number;
  pending: number;
}) {
  return (
          <section aria-label="Resumo dos seus convites" className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <article className="rounded-2xl border border-app-line bg-app-surface p-5 shadow-app-xs">
              <span className="flex size-9 items-center justify-center rounded-xl bg-app-brand-soft text-app-brand-ink">
                <CalendarDays className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-4 text-xs font-medium text-app-ink-muted">Convites recebidos</p>
              <p className="mt-1 font-heading text-3xl font-semibold">{received}</p>
              <Link className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-app-brand-ink" href="/convidado/convites">
                Ver detalhes <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </article>
            <article className="rounded-2xl border border-app-line bg-app-surface p-5 shadow-app-xs">
              <span className="flex size-9 items-center justify-center rounded-xl bg-app-success/10 text-app-success-ink">
                <CheckCircle2 className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-4 text-xs font-medium text-app-ink-muted">Presenças confirmadas</p>
              <p className="mt-1 font-heading text-3xl font-semibold">{confirmed}</p>
              <p className="mt-2 text-xs text-app-ink-muted">Sua resposta já foi registrada.</p>
            </article>
            <article className="col-span-2 rounded-2xl border border-app-line bg-app-surface p-5 shadow-app-xs lg:col-span-1">
              <span className="flex size-9 items-center justify-center rounded-xl bg-app-warning/10 text-app-warning-ink">
                <Clock3 className="size-4" aria-hidden="true" />
              </span>
              <p className="mt-4 text-xs font-medium text-app-ink-muted">Aguardando resposta</p>
              <p className="mt-1 font-heading text-3xl font-semibold">{pending}</p>
              <p className="mt-2 text-xs text-app-ink-muted">Revise as celebrações pendentes.</p>
            </article>
          </section>
  );
}
