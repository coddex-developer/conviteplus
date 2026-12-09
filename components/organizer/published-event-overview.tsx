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
      <section aria-labelledby="event-title" className="relative isolate overflow-hidden rounded-app-2xl border border-violet-300/30 bg-gradient-to-br from-violet-950 via-violet-800 to-violet-600 p-5 text-white sm:min-h-64 sm:p-8">
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMid slice">
          <path d="M580 0 C760 140 830 -80 1000 50 V300 H680 C920 170 650 150 580 0Z" fill="#c4b5fd" opacity=".19" />
          <path d="M760 0 C650 120 1050 100 850 300 H1000 V0Z" fill="#ddd6fe" opacity=".23" />
          <circle cx="900" cy="70" r="110" fill="none" stroke="#ede9fe" strokeWidth="2" opacity=".25" />
        </svg>
        <div className="flex items-center gap-4 sm:gap-6">
          {event.image && <div role="img" aria-label="Capa do convite" className="size-24 shrink-0 rounded-xl border border-white/25 bg-white/10 bg-contain bg-center bg-no-repeat sm:size-40" style={{ backgroundImage: `url(${JSON.stringify(event.image)})` }} />}
          <div className="min-w-0 space-y-2">
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{labels[status]}</span>
            <h1 id="event-title" className="break-words font-heading text-2xl font-semibold tracking-tight sm:text-4xl">{event.eventName}</h1>
            <p className="text-sm text-violet-100">{[formatEventDate(event.dateOfEvent), event.timeOfEvent].filter(Boolean).join(" · ")}</p>
            {address && <p className="break-words text-sm text-violet-100">{event.locationUrl ? <a className="underline" href={event.locationUrl} rel="noopener noreferrer" target="_blank">{address}</a> : address}</p>}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-start gap-2">
          {!archived && <Link className={secondary + " bg-white text-violet-950 hover:bg-violet-100"} href={`${basePath}/editar`}>Editar evento</Link>}
          <Link className={secondary + " bg-white text-violet-950 hover:bg-violet-100"} href={`/convite/${event._id}`}>Visualizar convite</Link>
          {!archived && <Button variant="outline" className="min-h-11 bg-white text-violet-950 hover:bg-violet-100" aria-label="Mais opções" onClick={onSettings}>⋯</Button>}
          {published && <Button variant="outline" className="min-h-11 bg-white text-violet-950 hover:bg-violet-100" onClick={onCopy}><Copy aria-hidden="true" />Copiar link</Button>}
        </div>
      </section>
      {nextSteps}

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
