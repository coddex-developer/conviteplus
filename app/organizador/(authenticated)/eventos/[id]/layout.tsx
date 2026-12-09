import { Suspense, type ReactNode } from "react";
import { EventHub } from "@/features/events";
import { eventHubForOrganizer } from "@/features/events/server/event-hub";
import { PageSpinner } from "@/components/ui/page-spinner";

async function EventContext({ params, children }: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  const { id } = await params;
  return <EventHub {...await eventHubForOrganizer(id)}>{children}</EventHub>;
}

export default function Layout(props: { params: Promise<{ id: string }>; children: ReactNode }) {
  return <Suspense fallback={<PageSpinner label="Carregando evento" />}>
    <EventContext {...props} />
  </Suspense>;
}
