import { OrganizerEventForm } from "@/components/organizer/organizer-event-form";
import { requireOrganizerPage } from "@/lib/organizer-page";

export default async function Page() {
  await requireOrganizerPage();
  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-heading text-3xl font-semibold">Novo evento</h1>
      <OrganizerEventForm />
    </section>
  );
}
