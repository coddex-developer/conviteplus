import { EventTemplatesClient } from "@/components/dashboard/event-templates-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

type Props = { params: Promise<{ id: string }> };

export default function EventModelsPage({ params }: Props) {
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
