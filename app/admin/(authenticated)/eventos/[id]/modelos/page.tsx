import { EventTemplatesClient } from "@/components/dashboard/event-templates-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { params: Promise<{ id: string }> };

export default function EventModelsPage({ params }: Props) {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
    >
      <AuthenticatedEventModels params={params} />
    </Suspense>
  );
}

async function AuthenticatedEventModels({ params }: Props) {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/entrar");
  }
  const { id } = await params;
  return <EventTemplatesClient eventId={id} />;
}
