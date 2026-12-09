import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { AppSurface } from "@/components/ui/app-surfaces";
import { buttonVariants } from "@/components/ui/button";
import { eventJourney, type EventJourneyInput } from "@/features/events/domain/event-journey";

export function EventNextSteps({ input }: { input: EventJourneyInput }) {
  const journey = eventJourney(input), completed = journey.checklist.filter(item => item.complete).length;
  return <AppSurface className="w-full min-w-0 max-w-full space-y-4 p-4 sm:p-6" aria-labelledby="next-step-heading" data-organizer-next-step>
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-4"><div className="min-w-0 max-w-xl [overflow-wrap:anywhere]"><p className="mb-1 text-xs font-semibold uppercase tracking-wider text-app-brand-ink">Próximo passo</p><h2 id="next-step-heading" className="font-heading text-xl font-semibold">{journey.title}</h2><p className="mt-2 text-sm leading-6 text-app-ink-muted">{journey.description}</p></div><Link href={journey.href} className={buttonVariants({ className: "h-auto min-h-11 min-w-0 max-w-full whitespace-normal text-center" })}>{journey.action}<ArrowRight aria-hidden="true" /></Link></div>
    {journey.checklist.length > 0 && <details className="border-t border-app-line pt-2" open={completed < journey.checklist.length}>
      <summary className="cursor-pointer py-2 text-sm font-semibold">Preparação do evento · {completed} de {journey.checklist.length} itens concluídos</summary>
      <ul className="grid min-w-0 grid-cols-1 gap-2 py-2 sm:grid-cols-3">{journey.checklist.map(item => <li key={item.label} className="min-w-0"><Link href={item.href} className="flex min-h-11 items-start gap-2 rounded-app-lg p-2 text-sm hover:bg-app-surface-muted">{item.complete ? <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-app-success-ink" /> : <Circle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-app-ink-muted" />}<span className="min-w-0 [overflow-wrap:anywhere]"><span className="sr-only">{item.complete ? "Concluído: " : "A preparar: "}</span>{item.label}</span></Link></li>)}</ul>
      <p className="text-xs leading-5 text-app-ink-muted">O checklist mostra as configurações salvas. Confira o conteúdo na prévia antes de publicar.</p>
    </details>}
  </AppSurface>;
}
