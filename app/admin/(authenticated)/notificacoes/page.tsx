import { AdminNotificationHistoryClient } from "@/components/dashboard/admin-notification-history-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { searchParams: Promise<{ preferencias?: string }> };
export default function AdminNotificationHistoryPage({ searchParams }: Props) {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
    >
      <AuthenticatedNotificationHistory searchParams={searchParams} />
    </Suspense>
  );
}

async function AuthenticatedNotificationHistory({ searchParams }: Props) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const query = await searchParams;
  return <AdminNotificationHistoryClient initialPreferencesOpen={query.preferencias === "1"} />;
}
