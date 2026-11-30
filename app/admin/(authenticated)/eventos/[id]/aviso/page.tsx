import { EventBroadcastClient } from "@/components/dashboard/event-broadcast-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { params: Promise<{ id: string }> };

export default function EventBroadcastPage({ params }: Props) {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
    >
      <AuthenticatedEventBroadcast params={params} />
    </Suspense>
  );
}

async function AuthenticatedEventBroadcast({ params }: Props) {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/entrar");
  }
  const { id } = await params;
  return <EventBroadcastClient eventId={id} />;
}
