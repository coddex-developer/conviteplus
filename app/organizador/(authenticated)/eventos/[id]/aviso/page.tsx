import { Suspense } from "react";
import { EventBroadcastClient } from "@/components/dashboard/event-broadcast-client";
import { PageSpinner } from "@/components/ui/page-spinner";
import { getOrganizerPageEvent } from "@/lib/organizer-page";

async function OrganizerBroadcast({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await getOrganizerPageEvent(id);
  return <EventBroadcastClient eventId={id} organizer />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando convidados" />}><OrganizerBroadcast params={params} /></Suspense>;
}
