import Link from "next/link";
import { notFound } from "next/navigation";
import { InvitationEditor } from "@/components/organizer/invitation-editor";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { featureEnabled } from "@/lib/feature-flags";
import { DEFAULT_INVITATION_DESIGN, invitationDesignForClient } from "@/lib/invitation-design";
import EventDB from "@/models/EventDB";
import InvitationRevisionDB from "@/models/InvitationRevisionDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [scope, { id }] = await Promise.all([requireOrganizerPage(), params]);
  if (!/^[a-f0-9]{24}$/i.test(id) || !(await featureEnabled("inviteEditor"))) notFound();
  const event = await EventDB.findOne({ _id: id, organizationId: scope.organizationId, archivedAt: null })
    .select("image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl invitationVersion invitationDraft").lean();
  if (!event) notFound();
  const entries = await InvitationRevisionDB.find({ eventId: event._id }).select("number action").sort({ number: -1 }).limit(20).lean();
  const { image, eventName, dateOfEvent, timeOfEvent, addressOfEvent, city, state, locationUrl } = event;
  return <section className="space-y-5"><Link href={`/organizador/eventos/${id}`} className="text-sm underline">Voltar ao evento</Link><PageHeader eyebrow="Design" title="Editor de convite" description="Personalize o conteúdo e a aparência do convite." />
    <InvitationEditor eventId={id} event={{ image, eventName, dateOfEvent, timeOfEvent, addressOfEvent, city, state, locationUrl }}
      initial={invitationDesignForClient(event.invitationDraft) ?? DEFAULT_INVITATION_DESIGN} initialVersion={event.invitationVersion ?? 0}
      revisions={entries.map((entry) => ({ number: entry.number, action: entry.action }))} />
  </section>;
}
