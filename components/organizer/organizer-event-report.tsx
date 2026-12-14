import Link from "next/link";
import { Printer, ChevronRight } from "lucide-react";
import { AppSurface } from "@/components/ui/app-surfaces";
import { buttonVariants } from "@/components/ui/button";
import { ParticipantExportButton } from "./participant-export-button";
import { EventReuseActions } from "./event-reuse-actions";
import type { organizerEventReport } from "@/features/events/server/event-report";

type OverviewActionsData = Pick<Awaited<ReturnType<typeof organizerEventReport>>, "id" | "eventName" | "ticket" | "archived" | "minDate" | "templateDesign">;

export function OrganizerEventOverviewActions({ data, settings = false }: { data: OverviewActionsData; settings?: boolean }) {
  const base = `/organizador/eventos/${data.id}`;
  if (settings) return <>
    <section className="space-y-2 border-t border-app-line pt-3" aria-label="Dados e compartilhamento">
      <h3 className="text-sm font-semibold">Dados e compartilhamento</h3>
      <ParticipantExportButton eventId={data.id} settings />
      {!data.archived && <Link href={`${base}/imprimir`} className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-app-line px-3 py-2 text-left transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60" aria-label="Imprimir lista"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Printer aria-hidden="true" className="size-5"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Imprimir lista</span><span className="mt-0.5 block text-xs text-app-ink-muted">Versão pronta para impressão.</span></span><ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/></Link>}
      <p className="text-xs leading-5 text-app-ink-muted">CSV de até 10.000 participantes. Compartilhe dados apenas com a equipe autorizada. Confirmação de presença representa a resposta do convidado, não o comparecimento físico.</p>
    </section>
    <section className="space-y-2 border-t border-app-line pt-3" aria-label="Reutilizar evento">
      <h3 className="text-sm font-semibold">Reutilizar evento</h3>
      <EventReuseActions eventId={data.id} eventName={data.eventName} ticket={data.ticket} minDate={data.minDate} templateDesign={data.templateDesign} settings />
    </section>
  </>;
  return (
    <AppSurface as="section" id="event-overview-actions" aria-labelledby="event-overview-actions-heading" className="min-w-0 space-y-4 p-4 sm:p-6 scroll-mt-28">
      <h2 id="event-overview-actions-heading" className="font-heading text-lg font-semibold">Ações do evento</h2>
      <div className="flex flex-wrap gap-2">
        <ParticipantExportButton eventId={data.id} />
        {!data.archived && <Link href={`${base}/aviso`} className={buttonVariants({ variant: "outline", className: "min-w-0 whitespace-normal" })}>Enviar aviso</Link>}
        {data.ticket && <Link href="/organizador/ingressos/recebimentos" className={buttonVariants({ variant: "outline", className: "min-w-0 whitespace-normal" })}>Recebimentos e reembolsos</Link>}
      </div>
      <p className="text-xs leading-5 text-app-ink-muted">O CSV inclui até 10.000 participantes. Compartilhe os dados pessoais apenas com a equipe autorizada. {data.ticket ? "Presença considera as entradas registradas na portaria." : "Confirmação de presença representa a resposta do convidado, não o comparecimento físico."}</p>
      <div className="space-y-3 border-t border-app-line pt-4">
        <h3 className="text-sm font-semibold">Reutilizar evento</h3>
        <EventReuseActions eventId={data.id} eventName={data.eventName} ticket={data.ticket} minDate={data.minDate} templateDesign={data.templateDesign} />
      </div>
    </AppSurface>
  );
}
