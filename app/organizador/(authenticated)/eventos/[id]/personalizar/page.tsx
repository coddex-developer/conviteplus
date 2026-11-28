import Link from "next/link";
import { notFound } from "next/navigation";
import { InvitationEditor } from "@/components/organizer/invitation-editor";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { featureEnabled } from "@/lib/feature-flags";
import { DEFAULT_INVITATION_DESIGN, invitationDesignForClient } from "@/lib/invitation-design";
import EventDB from "@/models/EventDB";
import InvitationRevisionDB from "@/models/InvitationRevisionDB";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [scope, { id }] = await Promise.all([requireOrganizerPage(), params]);
  if (!/^[a-f0-9]{24}$/i.test(id) || !(await featureEnabled("inviteEditor"))) notFound();
  const event = await EventDB.findOne({ _id: id, organizationId: scope.organizationId, archivedAt: null })
    .select("eventName dateOfEvent timeOfEvent addressOfEvent city state invitationVersion invitationDraft").lean();
  if (!event) notFound();
  const entries = await InvitationRevisionDB.find({ eventId: event._id }).select("number action").sort({ number: -1 }).limit(20).lean();
  const { eventName, dateOfEvent, timeOfEvent, addressOfEvent, city, state } = event;
  return <section className="space-y-5"><Link href={`/organizador/eventos/${id}`} className="text-sm underline">Voltar ao evento</Link><h1 className="font-heading text-3xl font-semibold">Editor de convite</h1>
    <InvitationEditor eventId={id} event={{ eventName, dateOfEvent, timeOfEvent, addressOfEvent, city, state }}
      initial={invitationDesignForClient(event.invitationDraft) ?? DEFAULT_INVITATION_DESIGN} initialVersion={event.invitationVersion ?? 0}
      revisions={entries.map((entry) => ({ number: entry.number, action: entry.action }))} />
  </section>;
}
