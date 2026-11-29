import { OrganizerEventForm } from "@/components/organizer/organizer-event-form";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import { redirect } from "next/navigation";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getOrganizerPageEvent(id);
  if (event.archivedAt) redirect(`/organizador/eventos/${id}`);
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-heading text-3xl font-semibold">Editar evento</h1>
      <OrganizerEventForm initial={{
        ...event,
        _id: id,
        published: event.published !== false,
        allowOpenList: event.allowOpenList !== false,
        allowRsvpChanges: event.allowRsvpChanges !== false,
        allowCompanions: event.allowCompanions === true,
        rsvpDeadline: event.rsvpDeadline?.toISOString() ?? null,
      }} />
    </section>
  );
}
