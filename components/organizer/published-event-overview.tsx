import Link from "next/link";
import { Copy } from "lucide-react";
import type { ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatEventDate, formatDateTime } from "@/lib/date-format";
import type { EffectivePublicationStatus } from "@/lib/event-publication-status";
import type { EventDetails } from "@/lib/event-management-types";

type Props = {
  details: EventDetails;
  status?: EffectivePublicationStatus;
  nextSteps?: ReactNode;
  publicInvitationHref?: string;
  basePath: string;
  onCopy: () => void;
  onCommunication: () => void;
  onSettings: () => void;
  publicationControl: ReactNode;
};

export function PublishedEventOverview({
  details: { event, stats }, basePath, onCopy, onCommunication, onSettings, publicationControl, status = "published", nextSteps, publicInvitationHref,
}: Props) {
  const published = status === "published", archived = status === "archived";
  const labels = { published: "Convite publicado", draft: "Rascunho", paused: "Publicação pausada", expired: "Cobertura encerrada", archived: "Evento arquivado" };
  const address = [event.addressOfEvent, event.city, event.state].filter(Boolean).join(", ");
  const panel = "min-w-0 max-w-full rounded-app-2xl border border-app-line bg-app-surface p-4 sm:p-6";
  const secondary = buttonVariants({ variant: "outline", className: "h-auto min-h-11 min-w-0 max-w-full whitespace-normal text-center" });

  return (
    <div className="w-full min-w-0 max-w-full space-y-5 text-app-ink">
      <h1 className="[overflow-wrap:anywhere] font-heading text-2xl font-semibold tracking-tight sm:text-4xl">{event.eventName}</h1>
      {nextSteps}
      <section aria-labelledby="share-heading" className="min-w-0 max-w-full overflow-hidden rounded-app-2xl border border-app-line bg-app-surface md:flex">
        <div className="min-w-0 flex-1 space-y-3 p-4 sm:p-7">
          <span className="inline-flex rounded-full bg-app-success-soft px-3 py-1 text-xs font-semibold text-app-success-ink">{labels[status]}</span>
          <h2 id="share-heading" className="font-heading text-2xl font-semibold">{published ? "Compartilhe seu convite" : "Seu convite"}</h2>
          <p className="text-sm text-app-ink-muted [overflow-wrap:anywhere]">
            {[formatEventDate(event.dateOfEvent), event.timeOfEvent].filter(Boolean).join(" · ")}
            {address && <> · {event.locationUrl ? <a className="underline" href={event.locationUrl} rel="noopener noreferrer" target="_blank">{address}</a> : address}</>}
          </p>
          <div className="flex min-w-0 flex-wrap gap-2">
            {published && <Button className="h-auto min-h-11 min-w-0 max-w-full whitespace-normal text-center" onClick={onCopy}><Copy aria-hidden="true" />Copiar link</Button>}
            {published && publicInvitationHref && <Link className={secondary} href={publicInvitationHref}>Ver convite</Link>}
            {!published && !archived && <Link className={secondary} href={`${basePath}/editar`}>Prévia no estúdio</Link>}
          </div>
        </div>
        {event.image && <div aria-hidden="true" className="hidden w-1/3 bg-cover bg-center md:block" style={{ backgroundImage: `url(${JSON.stringify(event.image)})` }} />}
      </section>

      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="attendance-heading" className={panel}>
          <h2 id="attendance-heading" className="font-heading text-xl font-semibold">Confirmações</h2>
          <p className="my-3"><strong className="text-3xl tabular-nums">{stats.confirmedPeople}</strong> pessoas confirmadas</p>
          <dl className="divide-y divide-app-line text-sm">
            {[
              ["Convidados na lista", stats.total], ["Respostas afirmativas", stats.confirmed],
              ["Acompanhantes confirmados", stats.confirmedCompanions ?? 0], ["Talvez", stats.maybe],
              ["Aguardando resposta", stats.pending], ["Não vão", stats.declined],
            ].map(([label, value]) => <div key={label} className="flex min-w-0 items-baseline justify-between gap-2 py-1.5"><dt className="min-w-0 [overflow-wrap:anywhere]">{label}</dt><dd className="shrink-0 font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          <Link href="#lista-convidados" className="mt-3 inline-flex min-h-11 items-center font-semibold text-app-brand-ink underline">Ver lista de convidados</Link>
        </section>
        <section aria-labelledby="manage-heading" className={panel}>
          <h2 id="manage-heading" className="mb-4 font-heading text-xl font-semibold">Gerenciar evento</h2>
          <div className="grid min-w-0 grid-cols-1 gap-2">
            {!archived && <><Link className={secondary} href={`${basePath}/editar`}>Editar convite</Link>
            <Button className="h-auto min-h-11 min-w-0 max-w-full whitespace-normal text-center" variant="outline" onClick={onCommunication}>Comunicação</Button>
            <Button className="h-auto min-h-11 min-w-0 max-w-full whitespace-normal text-center" variant="outline" onClick={onSettings}>Ajustes do evento</Button></>}
            <Link className={secondary} href={`${basePath}/relatorio`}>Relatório e exportação</Link>
          </div>
          <details className="mt-4 border-t border-app-line pt-2 text-sm">
            <summary className="cursor-pointer py-3 font-semibold">Publicação e regras de presença</summary>
            <div className="space-y-2 pb-2">
              <p>{event.allowRsvpChanges ? "Alteração de resposta ativa" : "Alteração de resposta desativada"}</p>
              {event.rsvpDeadline && <p>Prazo de resposta: {formatDateTime(event.rsvpDeadline)}</p>}
              {event.allowCompanions && <p>{event.maxCompanionsPerGuest == null ? "Acompanhantes permitidos" : `Até ${event.maxCompanionsPerGuest} acompanhante(s)`}</p>}
              {!archived && publicationControl}
            </div>
          </details>
        </section>
      </div>
    </div>
  );
}
