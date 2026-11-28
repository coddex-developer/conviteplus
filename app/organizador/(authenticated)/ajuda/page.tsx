
import { SupportCenter } from "@/components/support/support-center";
import { requireOrganizerPage } from "@/lib/organizer-page";
export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  const [scope, { antes }] = await Promise.all([requireOrganizerPage(), searchParams]);
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  return <SupportCenter role="organizer" requesterId={scope.userId} organizationId={scope.organizationId} before={before} />;
}
