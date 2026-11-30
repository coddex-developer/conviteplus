import { AdminNotificationHistoryClient } from "@/components/dashboard/admin-notification-history-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

export default function AdminNotificationHistoryPage() {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
    >
      <AuthenticatedNotificationHistory />
    </Suspense>
  );
}

async function AuthenticatedNotificationHistory() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AdminNotificationHistoryClient />;
}
