import { Suspense } from "react";
import { EventDetailClient } from "@/components/dashboard/event-detail-client";
import { getBillingEntitlements, isEventPublicationActive } from "@/lib/billing";
import { getOrganizerPageEvent, requireOrganizerPage } from "@/lib/organizer-page";
import EventLoading from "./loading";

type Props = { params: Promise<{ id: string }> };

async function OrganizerEventDetail({ params }: Props) {
  const { id } = await params;
  const [scope, event] = await Promise.all([requireOrganizerPage(), getOrganizerPageEvent(id)]);
  const entitlements = await getBillingEntitlements(scope.organizationId, event._id);
  const subscriptionActive = ["active", "cancellation_scheduled"].includes(entitlements.subscriptionStatus);
  const publicationActive = subscriptionActive || Boolean(event.billingGrant && await isEventPublicationActive(event));
  return <EventDetailClient eventId={id} organizer publicationActive={publicationActive} />;
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<EventLoading />}>
      <OrganizerEventDetail params={params} />
    </Suspense>
  );
}
