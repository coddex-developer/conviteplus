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
  basePath: string;
  onCopy: () => void;
  onCommunication: () => void;
  onSettings: () => void;
  publicationControl: ReactNode;
};

export function PublishedEventOverview({
  details: { event, stats }, basePath, onCopy, onCommunication, onSettings, publicationControl, status = "published", nextSteps,
}: Props) {
  const published = status === "published", archived = status === "archived";
  const labels = { published: "Convite publicado", draft: "Rascunho", paused: "Publicação pausada", expired: "Cobertura encerrada", archived: "Evento arquivado" };
  const address = [event.addressOfEvent, event.city, event.state].filter(Boolean).join(", ");
  const panel = "rounded-app-2xl border border-app-line bg-app-surface p-5 sm:p-6";
  const secondary = buttonVariants({ variant: "outline", className: "min-h-11" });

  return (
    <div className="space-y-5 text-app-ink">
      <h1 className="break-words font-heading text-3xl font-semibold tracking-tight sm:text-4xl">{event.eventName}</h1>
      {nextSteps}
      <section aria-labelledby="share-heading" className="overflow-hidden rounded-app-2xl border border-app-line bg-app-surface md:flex">
        <div className="min-w-0 flex-1 space-y-3 p-5 sm:p-7">
          <span className="inline-flex rounded-full bg-app-success-soft px-3 py-1 text-xs font-semibold text-app-success-ink">{labels[status]}</span>
          <h2 id="share-heading" className="font-heading text-2xl font-semibold">{published ? "Compartilhe seu convite" : "Seu convite"}</h2>
          <p className="text-sm text-app-ink-muted">
            {[formatEventDate(event.dateOfEvent), event.timeOfEvent].filter(Boolean).join(" · ")}
            {address && <> · {event.locationUrl ? <a className="underline" href={event.locationUrl} rel="noopener noreferrer" target="_blank">{address}</a> : address}</>}
          </p>
          <div className="flex flex-wrap gap-2">
            {published && <Button className="min-h-11" onClick={onCopy}><Copy aria-hidden="true" />Copiar link</Button>}
            <Link className={secondary} href={`${basePath}/visualizar`}>Ver convite</Link>
          </div>
        </div>
        {event.image && <div aria-hidden="true" className="hidden w-1/3 bg-cover bg-center md:block" style={{ backgroundImage: `url(${JSON.stringify(event.image)})` }} />}
      </section>

      <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
        <section aria-labelledby="attendance-heading" className={panel}>
          <h2 id="attendance-heading" className="font-heading text-xl font-semibold">Confirmações</h2>
          <p className="my-3"><strong className="text-3xl tabular-nums">{stats.confirmedPeople}</strong> pessoas confirmadas</p>
          <dl className="divide-y divide-app-line text-sm">
            {[
              ["Convidados na lista", stats.total], ["Respostas afirmativas", stats.confirmed],
              ["Acompanhantes confirmados", stats.confirmedCompanions ?? 0], ["Talvez", stats.maybe],
              ["Aguardando resposta", stats.pending], ["Não vão", stats.declined],
            ].map(([label, value]) => <div key={label} className="flex justify-between gap-4 py-1.5"><dt>{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
          </dl>
          <Link href="#lista-convidados" className="mt-3 inline-flex min-h-11 items-center font-semibold text-app-brand-ink underline">Ver lista de convidados</Link>
        </section>
        <section aria-labelledby="manage-heading" className={panel}>
          <h2 id="manage-heading" className="mb-4 font-heading text-xl font-semibold">Gerenciar evento</h2>
          <div className="grid gap-2">
            {!archived && <><Link className={secondary} href={`${basePath}/editar`}>Editar convite</Link>
            <Button className="min-h-11" variant="outline" onClick={onCommunication}>Comunicação</Button>
            <Button className="min-h-11" variant="outline" onClick={onSettings}>Ajustes do evento</Button></>}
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
