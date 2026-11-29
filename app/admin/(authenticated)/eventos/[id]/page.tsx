import { EventDetailClient } from "@/components/dashboard/event-detail-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/admin/eventos/[id]">;

export default function EventDetailsPage({
  params,
}: Pick<Props, "params">) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-background px-4">
          <p className="text-sm text-muted-foreground" role="status">
            Verificando acesso...
          </p>
        </main>
      }
    >
      <AuthenticatedEventDetails params={params} />
    </Suspense>
  );
}

async function AuthenticatedEventDetails({
  params,
}: Pick<Props, "params">) {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/entrar");
  }
  const { id } = await params;
  return <EventDetailClient eventId={id} />;
}
