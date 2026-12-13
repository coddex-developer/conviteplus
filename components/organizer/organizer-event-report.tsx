import Link from "next/link";
import { AppSurface } from "@/components/ui/app-surfaces";
import { buttonVariants } from "@/components/ui/button";
import { ParticipantExportButton } from "./participant-export-button";
import { EventReuseActions } from "./event-reuse-actions";
import type { organizerEventReport } from "@/features/events/server/event-report";

type OverviewActionsData = Pick<Awaited<ReturnType<typeof organizerEventReport>>, "id" | "eventName" | "ticket" | "archived" | "minDate" | "templateDesign">;

export function OrganizerEventOverviewActions({ data }: { data: OverviewActionsData }) {
  const base = `/organizador/eventos/${data.id}`;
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
