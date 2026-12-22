import { Suspense } from "react";
import { redirect } from "next/navigation";
import { PageSpinner } from "@/components/ui/page-spinner";
import { publicTicketDestination } from "@/lib/ticketing/public-destination";
import InvitationClient from "./invitation-client";

export { invitationMetadata as generateMetadata } from "@/lib/invitation-metadata";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const destination = await publicTicketDestination(id);
  if (destination) redirect(destination);
  return <InvitationClient />;
}

export default function InvitationPage(props: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando convite" />}><Content {...props} /></Suspense>;
}
