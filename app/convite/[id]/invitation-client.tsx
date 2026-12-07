"use client";

import { Suspense } from "react";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { InvitationView } from "@/components/invitation-view";
import { PageSpinner } from "@/components/ui/page-spinner";

function InvitationContent() {
  const { id } = useParams<{ id: string }>();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  return <InvitationView id={id} invitationToken={searchParams.get("token") ?? ""}
    loginReturnTo={query ? pathname + "?" + query : pathname} />;
}

export default function InvitationPage() {
  return (
    <Suspense fallback={<PageSpinner label="Carregando convite" />}>
      <InvitationContent />
    </Suspense>
  );
}
