import { OrganizerEventForm } from "@/components/organizer/organizer-event-form";
import { InvitationStudio } from "@/components/organizer/invitation-studio";
import { Suspense } from "react";
import { featureEnabled } from "@/lib/feature-flags";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

async function NewEvent() {
  const scope = await requireOrganizerPage();
  if (await featureEnabled("inviteEditor")) return <InvitationStudio organizationId={String(scope.organizationId)} ticketingEnabled={process.env.TICKETING_EXPERIMENTAL === "true"} />;
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <PageHeader eyebrow="Criação" title="Novo evento" description="Configure os detalhes da celebração e crie um rascunho." />
      <OrganizerEventForm />
    </section>
  );
}

export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando criação do convite" />}><NewEvent /></Suspense>;
}
