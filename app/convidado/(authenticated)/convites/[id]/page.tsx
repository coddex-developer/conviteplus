import { InvitationView } from "@/components/invitation-view";
import { hasValidGuestSession } from "@/lib/guest-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";
import { guestListReturnTo } from "@/features/guest/ui/guest-presentation";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ returnTo?: string | string[] }> };

export default function GuestEventDetailsPage({
  params, searchParams,
}: Props) {
  return (
    <Suspense
      fallback={<PageSpinner label="Carregando evento" />}
    >
      <AuthenticatedGuestEventDetails params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function AuthenticatedGuestEventDetails({
  params, searchParams,
}: Props) {
  if (!(await hasValidGuestSession())) redirect("/convidado/entrar");
  const { id } = await params;
  const dashboardReturnTo = guestListReturnTo((await searchParams).returnTo);
  return <InvitationView key={id} id={id} invitationToken="" loginReturnTo={`/convidado/convites/${id}`} dashboardMode dashboardReturnTo={dashboardReturnTo} />;
}
