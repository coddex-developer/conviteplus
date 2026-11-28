import { GuestEventDetailsClient } from "@/components/guest/guest-event-details-client";
import { hasValidGuestSession } from "@/lib/guest-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default function GuestEventDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-4">
          <p className="text-sm text-muted-foreground" role="status">
            Carregando evento...
          </p>
        </main>
      }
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
  return <GuestEventDetailsClient eventId={id} />;
}
