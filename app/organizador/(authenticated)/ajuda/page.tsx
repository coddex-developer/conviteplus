
import { SupportCenter } from "@/components/support/support-center";
import { requireOrganizerPage } from "@/lib/organizer-page";
export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string; chamado?: string }> }) {
  const [scope, { antes, chamado }] = await Promise.all([requireOrganizerPage(), searchParams]);
  return <SupportCenter role="organizer" scope={{ requesterRole: "organizer", requesterId: scope.userId, organizationId: scope.organizationId }}
    before={antes} selected={chamado} />;
}
