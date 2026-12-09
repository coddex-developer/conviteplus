import Link from "next/link";
import { Copy, UsersRound, CircleCheck, Clock3, CircleHelp, CircleX, UserRoundPlus, MoreHorizontal, Eye, Pencil } from "lucide-react";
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
      <section aria-labelledby="event-title" className="relative isolate overflow-hidden rounded-app-2xl border border-violet-300/30 bg-gradient-to-br from-violet-950 via-violet-800 to-violet-600 flex min-h-56 flex-col justify-center p-4 text-white sm:min-h-72 sm:p-8 lg:min-h-80">
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full" viewBox="0 0 1000 300" preserveAspectRatio="xMidYMid slice">
          <path d="M580 0 C760 140 830 -80 1000 50 V300 H680 C920 170 650 150 580 0Z" fill="#c4b5fd" opacity=".19" />
          <path d="M760 0 C650 120 1050 100 850 300 H1000 V0Z" fill="#ddd6fe" opacity=".23" />
          <circle cx="900" cy="70" r="110" fill="none" stroke="#ede9fe" strokeWidth="2" opacity=".25" />
        </svg>
        <div className="flex items-center gap-4 sm:gap-6">
          {event.image && <div role="img" aria-label="Capa do convite" className="size-24 shrink-0 rounded-xl min-[380px]:size-28 border border-white/25 bg-white/10 bg-contain bg-center bg-no-repeat sm:size-40" style={{ backgroundImage: `url(${JSON.stringify(event.image)})` }} />}
          <div className="min-w-0 space-y-2">
            <span className="inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">{labels[status]}</span>
            <h1 id="event-title" className="break-words font-heading text-2xl font-semibold tracking-tight sm:text-4xl">{event.eventName}</h1>
            <p className="text-sm text-violet-100">{[formatEventDate(event.dateOfEvent), event.timeOfEvent].filter(Boolean).join(" · ")}</p>
            {address && <p className="break-words text-sm text-violet-100">{event.locationUrl ? <a className="underline" href={event.locationUrl} rel="noopener noreferrer" target="_blank">{address}</a> : address}</p>}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-start gap-2">
          {!archived && <Link className={secondary + " bg-white text-violet-950 hover:bg-violet-100"} href={`${basePath}/editar`}><Pencil aria-hidden="true" className="size-4" />Editar evento</Link>}
          <Link className={secondary + " bg-white text-violet-950 hover:bg-violet-100"} href={published ? `/convite/${event._id}` : `${basePath}/visualizar`}><Eye aria-hidden="true" className="size-4" />Visualizar convite</Link>
          {!archived && <Button variant="outline" className="min-h-11 bg-white text-violet-950 hover:bg-violet-100" aria-label="Mais opções" onClick={onSettings}><MoreHorizontal aria-hidden="true" className="size-5" /></Button>}
          {published && <Button variant="outline" className="min-h-11 bg-white text-violet-950 hover:bg-violet-100" onClick={onCopy}><Copy aria-hidden="true" />Copiar link</Button>}
        </div>
      </section>
      {nextSteps}

      <section aria-labelledby="attendance-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="attendance-heading" className="font-heading text-xl font-semibold">Confirmações</h2>
          <Link href="#lista-convidados" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink underline underline-offset-4">Ver lista de convidados</Link>
        </div>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[
            {label:"Convidados na lista",value:stats.total,icon:UsersRound,tone:"bg-app-brand-soft text-app-brand-ink"},
            {label:"Confirmados",value:stats.confirmed,icon:CircleCheck,tone:"bg-app-success-soft text-app-success-ink"},
            {label:"Aguardando resposta",value:stats.pending,icon:Clock3,tone:"bg-app-warning-soft text-app-warning-ink"},
            {label:"Talvez",value:stats.maybe,icon:CircleHelp,tone:"bg-app-accent-soft text-app-accent-ink"},
            {label:"Não vão",value:stats.declined,icon:CircleX,tone:"bg-app-danger-soft text-app-danger-ink"},
            {label:"Acompanhantes confirmados",value:stats.confirmedCompanions ?? 0,icon:UserRoundPlus,tone:"bg-app-brand-soft text-app-brand-ink"},
          ].map(({label,value,icon:Icon,tone}) => <div key={label} className={`min-w-0 space-y-2 rounded-app-xl p-3 sm:p-5 ${tone}`}><dt className="flex items-center gap-2 text-xs font-semibold sm:text-sm"><Icon aria-hidden="true" className="size-5 shrink-0" /><span className="break-words">{label}</span></dt><dd className="font-heading text-2xl font-bold tabular-nums sm:text-3xl">{value}</dd></div>)}
        </dl>
        <p className="text-sm text-app-ink-muted"><strong className="text-app-ink tabular-nums">{stats.confirmedPeople}</strong> pessoas confirmadas, incluindo acompanhantes.</p>
      </section>
      <div className="grid gap-4">
        <section aria-labelledby="manage-heading" className={panel}>
          <h2 id="manage-heading" className="mb-4 font-heading text-xl font-semibold">Gerenciar evento</h2>
          <div className="grid gap-2">
            {!archived && <><Button className="min-h-11" variant="outline" onClick={onCommunication}>Comunicação</Button>
            <Link className={secondary} href={`${basePath}/convidados`}>Gerenciamento completo de convidados</Link></>}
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
