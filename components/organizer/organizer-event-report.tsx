import Link from "next/link";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { buttonVariants } from "@/components/ui/button";
import { formatEventDate } from "@/lib/date-format";
import { ParticipantExportButton } from "./participant-export-button";
import { EventReuseActions } from "./event-reuse-actions";
import { responseLabels, ticketParticipantLabels } from "@/features/events/domain/participant-export";
import type { organizerEventReport } from "@/features/events/server/event-report";

export type OrganizerEventReportData = Awaited<ReturnType<typeof organizerEventReport>>;
export function OrganizerEventReport({ data }: { data: OrganizerEventReportData }) {
  const base = `/organizador/eventos/${data.id}`, counts = data.counts;
  const emitted = (counts.issued ?? 0) + (counts.used ?? 0), attended = counts.used ?? 0;
  const confirmed = (counts.confirmed ?? 0) + data.companions;
  const labels = data.ticket ? ticketParticipantLabels : responseLabels;
  const metrics = data.ticket ? [["Ingressos emitidos", emitted], ["Entradas registradas", attended], ["Ainda sem entrada", counts.issued ?? 0], ["Cancelados", counts.cancelled ?? 0]] : [["Pessoas confirmadas", confirmed], ["Respostas afirmativas", counts.confirmed ?? 0], ["Acompanhantes confirmados", data.companions], ["Aguardando resposta", counts.pending ?? 0]];
  return <AppPage as="section" className="space-y-6">
    <PageHeader eyebrow={data.ended ? "Resultados do evento" : "Acompanhamento"} title="Relatório do evento" description={`${data.eventName} · ${formatEventDate(data.dateOfEvent)} às ${data.timeOfEvent}`} actions={<Link href={base} className={buttonVariants({ variant: "outline" })}>Visão geral</Link>} />
    <p className="rounded-app-lg bg-app-brand-soft px-4 py-3 text-sm text-app-brand-ink">{data.ended ? "A data prevista já passou. Os números refletem os registros atuais e podem mudar com atualizações posteriores." : "Resumo em andamento. O relatório continuará sendo atualizado até depois do evento."}</p>
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{metrics.map(([label, value]) => <AppSurface as="div" key={label} className="p-4 sm:p-5"><dt className="text-sm text-app-ink-muted">{label}</dt><dd className="mt-2 font-heading text-3xl font-semibold tabular-nums">{value}</dd></AppSurface>)}</dl>
    <p className="text-sm leading-6 text-app-ink-muted">{data.ticket ? `A presença considera apenas entradas registradas na portaria. ${counts.reserved ?? 0} reservas aguardam confirmação e não entram no total de ingressos emitidos.` : "Confirmação de presença é a resposta do convidado. Este relatório não registra nem presume comparecimento físico."}</p>
    <div className="grid gap-5 lg:grid-cols-2">
      <AppSurface className="space-y-4 p-5 sm:p-6"><h2 className="font-heading text-xl font-semibold">{data.ticket ? "Situação das inscrições" : "Respostas da lista"}</h2><dl className="divide-y divide-app-line">{Object.entries(labels).map(([state, label]) => <div key={state} className="flex justify-between gap-3 py-2"><dt><Link href={data.ticket ? `${base}/ingressos/participantes?status=${state}` : `${base}/convidados?estado=${state}`} className="text-sm text-app-brand-ink underline">{label}</Link></dt><dd className="font-semibold tabular-nums">{counts[state] ?? 0}</dd></div>)}</dl><p className="text-sm text-app-ink-muted">{data.total} {data.ticket ? "inscrições registradas" : "convidados na lista"}{data.ticket && emitted > 0 ? ` · ${Math.round(attended / emitted * 100)}% dos ingressos emitidos com entrada` : ""}.</p></AppSurface>
      <AppSurface className="space-y-4 p-5 sm:p-6"><h2 className="font-heading text-xl font-semibold">Continuar a partir daqui</h2><div className="flex flex-wrap gap-2"><ParticipantExportButton eventId={data.id} />{!data.archived && <Link href={`${base}/aviso`} className={buttonVariants({ variant: "outline" })}>Enviar mensagem {data.ticket ? "aos inscritos" : "aos convidados"}</Link>}</div><p className="text-sm leading-6 text-app-ink-muted">CSV com até 10.000 participantes por arquivo. Para listas maiores, exporte por estado na lista de participantes. O arquivo contém dados pessoais da sua lista; compartilhe apenas com a equipe que precisa deles.</p><div className="border-t border-app-line pt-4"><h3 className="mb-3 font-semibold">Prepare o próximo evento</h3><EventReuseActions eventId={data.id} eventName={data.eventName} ticket={data.ticket} minDate={data.minDate} templateDesign={data.templateDesign} /></div></AppSurface>
    </div>
    {data.ticket && <Link href="/organizador/ingressos/recebimentos" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink underline">Consultar recebimentos e reembolsos da organização</Link>}
  </AppPage>;
}
