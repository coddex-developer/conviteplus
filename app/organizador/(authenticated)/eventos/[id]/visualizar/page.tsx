import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, MapPin } from "lucide-react";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { formatEventDate } from "@/lib/date-format";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import { createInvitationToken } from "@/lib/invitation-token";
import { getEffectivePublicationStatus } from "@/lib/event-publication-status";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  if (event.ticketingMode) redirect(event.published ? `/ingressos/${encodeURIComponent(id)}` : `/organizador/eventos/${encodeURIComponent(id)}/ingressos`);
  if (await getEffectivePublicationStatus(event) === "published") redirect(`/convite/${encodeURIComponent(id)}?token=${encodeURIComponent(createInvitationToken(id))}`);
  // Rascunhos permanecem acessíveis somente no painel.
  const design = invitationDesignForClient(event.published !== false
    ? event.invitationPublished ?? event.invitationDraft
    : event.invitationDraft ?? event.invitationPublished);
  const image = event.image || "/images/logo.png";

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <Link href={`/organizador/eventos/${id}`} className="text-sm underline underline-offset-4">Voltar ao evento</Link>
      <PageHeader eyebrow="Visualização" title="Prévia do convite" description="Confira o convite antes de publicar." />
      <article className="overflow-hidden rounded-[1.75rem] border border-app-line bg-app-surface shadow-app-sm">
        <div className="aspect-[2/1] bg-app-brand-soft bg-contain bg-center bg-no-repeat"
          style={{ backgroundImage: `url(${JSON.stringify(image)})` }} />
        {design ? <div className="p-4"><InvitationAppearance design={design} event={event} /></div> : <div className="space-y-3 p-5 sm:p-7">
          <h2 className="font-heading text-3xl font-semibold">{event.eventName}</h2>
          <p className="flex items-center gap-2 text-sm"><CalendarDays size={16} aria-hidden="true" />{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}</p>
          <p className="flex items-center gap-2 text-sm"><MapPin size={16} aria-hidden="true" />{event.addressOfEvent}, {event.city} · {event.state}</p>
          {event.allowCompanions && event.companionNotice && <p className="text-sm">{event.companionNotice}</p>}
        </div>}
      </article>
    </section>
  );
}
