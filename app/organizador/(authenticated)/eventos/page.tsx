import { Suspense } from "react";
import { OrganizerEventsManager } from "@/components/organizer/organizer-events-manager";
import { listOrganizerEvents } from "@/lib/organizer-events";
import { requireOrganizerPage } from "@/lib/organizer-page";

type Props = {
  searchParams: Promise<{ arquivados?: string | string[]; antes?: string | string[] }>;
};

async function OrganizerEvents({ searchParams }: Props) {
  const [scope, query] = await Promise.all([requireOrganizerPage(), searchParams]);
  const archived = query.arquivados === "1";
  const before = typeof query.antes === "string" && /^[a-f0-9]{24}$/i.test(query.antes) ? query.antes : undefined;
  const { events, nextCursor } = await listOrganizerEvents(scope, { archived, before });

  return (
    <OrganizerEventsManager events={events} archived={archived} nextCursor={nextCursor} />
  );
}

export default function Page({ searchParams }: Props) {
  return (
    <div>
      <Suspense fallback={<p className="text-sm text-app-ink-muted" role="status">Carregando eventos…</p>}>
        <OrganizerEvents searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
