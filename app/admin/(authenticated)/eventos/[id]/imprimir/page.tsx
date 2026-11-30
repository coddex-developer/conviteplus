import { EventPrintClient } from "@/components/dashboard/event-print-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = PageProps<"/admin/eventos/[id]/imprimir">;

export default function EventPrintPage({
  params,
}: Pick<Props, "params">) {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
    >
      <AuthenticatedPrintPage params={params} />
    </Suspense>
  );
}

async function AuthenticatedPrintPage({
  params,
}: Pick<Props, "params">) {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/entrar");
  }
  const { id } = await params;
  return <EventPrintClient eventId={id} />;
}
