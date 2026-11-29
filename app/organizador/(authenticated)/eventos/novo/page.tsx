import { OrganizerEventForm } from "@/components/organizer/organizer-event-form";
import { InvitationStudio } from "@/components/organizer/invitation-studio";
import { Suspense } from "react";
import { featureEnabled } from "@/lib/feature-flags";
import { requireOrganizerPage } from "@/lib/organizer-page";

async function NewEvent() {
  const scope = await requireOrganizerPage();
  if (await featureEnabled("inviteEditor")) return <InvitationStudio organizationId={String(scope.organizationId)} />;
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-heading text-3xl font-semibold">Novo evento</h1>
      <OrganizerEventForm />
    </section>
  );
}

export default function Page() {
  return <Suspense fallback={<p role="status">Carregando a criação do convite…</p>}><NewEvent /></Suspense>;
}
