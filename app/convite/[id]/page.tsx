"use client";

import { Suspense } from "react";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { InvitationView } from "@/components/invitation-view";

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
    <Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-background px-4">
      <p className="text-sm text-muted-foreground">Carregando convite...</p>
    </main>}>
      <InvitationContent />
    </Suspense>
  );
}
