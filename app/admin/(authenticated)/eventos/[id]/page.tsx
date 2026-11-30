import { EventDetailClient } from "@/components/dashboard/event-detail-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = PageProps<"/admin/eventos/[id]">;

export default function EventDetailsPage({
  params,
}: Pick<Props, "params">) {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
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
