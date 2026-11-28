import { AdminNotificationHistoryClient } from "@/components/dashboard/admin-notification-history-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default function AdminNotificationHistoryPage() {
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
      <AuthenticatedNotificationHistory />
    </Suspense>
  );
}

async function AuthenticatedNotificationHistory() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AdminNotificationHistoryClient />;
}
