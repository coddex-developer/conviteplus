import { AdminEmailNotificationsClient } from "@/components/dashboard/admin-email-notifications-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

export default function AdminEmailNotificationsPage() {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
    >
      <AuthenticatedEmailNotifications />
    </Suspense>
  );
}

async function AuthenticatedEmailNotifications() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AdminEmailNotificationsClient />;
}
