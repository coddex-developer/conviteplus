import { EventPrintClient } from "@/components/dashboard/event-print-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/dashboard/events/[id]/print">;

export default function EventPrintPage({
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
      <AuthenticatedPrintPage params={params} />
    </Suspense>
  );
}

async function AuthenticatedPrintPage({
  params,
}: Pick<Props, "params">) {
  if (!(await hasValidAdminSession())) {
    redirect("/login");
  }
  const { id } = await params;
  return <EventPrintClient eventId={id} />;
}
