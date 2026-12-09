import { Suspense } from "react";
import { OrganizerEventsManager } from "@/components/organizer/organizer-events-manager";
import { organizerEventsPage } from "@/features/events/server/organizer-events-query";
import { organizerListQuery } from "@/features/events/domain/organizer-list-query";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function OrganizerEvents({ searchParams }: Props) {
  const [scope, query] = await Promise.all([requireOrganizerPage(), searchParams]);
  const filters = organizerListQuery(query);
  const { events, page, pageSize, total } = await organizerEventsPage(scope, filters);

  return (
    <OrganizerEventsManager key={JSON.stringify(filters)} events={events} filters={{ ...filters, page, before: undefined }} total={total} page={page} pageSize={pageSize} />
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <div>
      <Suspense fallback={<PageSpinner mode="section" label="Carregando eventos" />}>
        <OrganizerEvents searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
