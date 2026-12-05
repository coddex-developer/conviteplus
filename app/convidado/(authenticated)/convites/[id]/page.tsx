import { InvitationView } from "@/components/invitation-view";
import { hasValidGuestSession } from "@/lib/guest-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

export default function GuestEventDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={<PageSpinner label="Carregando evento" />}
    >
      <AuthenticatedGuestEventDetails params={params} />
    </Suspense>
  );
}

async function AuthenticatedGuestEventDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await hasValidGuestSession())) redirect("/convidado/entrar");
  const { id } = await params;
  return <InvitationView key={id} id={id} invitationToken="" loginReturnTo={`/convidado/convites/${id}`} dashboardMode />;
}
