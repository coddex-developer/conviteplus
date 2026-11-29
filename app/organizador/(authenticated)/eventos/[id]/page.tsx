import Link from "next/link";
import { Suspense } from "react";
import { CalendarDays, MapPin } from "lucide-react";
import { OrganizerEventActions } from "@/components/organizer/organizer-event-actions";
import { buttonVariants } from "@/components/ui/button";
import { featureEnabled } from "@/lib/feature-flags";
import { formatEventDate } from "@/lib/date-format";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import EventLoading from "./loading";

type Props = { params: Promise<{ id: string }> };

async function OrganizerEventDetail({ params }: Props) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  const base = `/organizador/eventos/${id}`;
  const archived = Boolean(event.archivedAt);
  const editorEnabled = !archived && await featureEnabled("inviteEditor");
  const published = !archived && event.published !== false;

  return (
    <section className="space-y-6">
      <div className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs sm:p-7">
        <p className="text-sm font-medium text-app-brand-ink">{archived ? "Arquivado" : published ? "Publicado" : "Rascunho"}</p>
        <h1 className="mt-1 font-heading text-3xl font-semibold">{event.eventName}</h1>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-app-ink-muted">
          <span className="inline-flex items-center gap-2"><CalendarDays size={16} aria-hidden="true" />{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}</span>
          <span className="inline-flex items-center gap-2"><MapPin size={16} aria-hidden="true" />{event.addressOfEvent}, {event.city} · {event.state}</span>
        </div>
        {event.rsvpDeadline && <p className="mt-3 text-sm text-app-ink-muted">Confirmações até {formatDateTimeInTimeZone(event.rsvpDeadline)}</p>}
        <div className="mt-6"><OrganizerEventActions id={id} archived={archived} published={published} /></div>
      </div>
      <nav aria-label="Gerenciar evento" className="flex flex-wrap gap-2">
        {!archived && <Link href={`${base}/editar`} className={buttonVariants({ variant: "secondary" })}>Editar informações</Link>}
        {editorEnabled && <Link href={`${base}/personalizar`} className={buttonVariants({ variant: "secondary" })}>Personalizar convite</Link>}
        <Link href={`${base}/convidados`} className={buttonVariants({ variant: "secondary" })}>Convidados</Link>
        <Link href={`${base}/presentes`} className={buttonVariants({ variant: "secondary" })}>Presentes</Link>
        <Link href={`${base}/confirmacoes`} className={buttonVariants({ variant: "secondary" })}>Confirmações</Link>
        <Link href={`${base}/visualizar`} className={buttonVariants({ variant: "outline" })}>Prévia do convite</Link>
        {published && <Link href={`/e/${event.slug ?? id}`} className={buttonVariants({ variant: "outline" })}>Página pública</Link>}
      </nav>
    </section>
  );
}

export default function Page({ params }: Props) {
  return (
    <div className="space-y-6">
      <Link href="/organizador/eventos" className="text-sm text-app-ink-muted underline underline-offset-4">Meus eventos</Link>
      <Suspense fallback={<EventLoading />}>
        <OrganizerEventDetail params={params} />
      </Suspense>
    </div>
  );
}
