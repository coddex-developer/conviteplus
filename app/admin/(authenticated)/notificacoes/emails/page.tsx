import { AdminEmailNotificationsClient } from "@/components/dashboard/admin-email-notifications-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default function AdminEmailNotificationsPage() {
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
      <AuthenticatedEmailNotifications />
    </Suspense>
  );
}

async function AuthenticatedEmailNotifications() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AdminEmailNotificationsClient />;
}
