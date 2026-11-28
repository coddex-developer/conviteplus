import { AdminNotificationDetailClient } from "@/components/dashboard/admin-notification-history-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

type Props = { params: Promise<{ type: string; id: string }> };

export default function AdminNotificationDetailPage({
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
      <AuthenticatedNotificationDetail params={params} />
    </Suspense>
  );
}

async function AuthenticatedNotificationDetail({
  params,
}: Pick<Props, "params">) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { type, id } = await params;
  if (type !== "request" && type !== "change") notFound();
  return <AdminNotificationDetailClient notificationId={id} type={type} />;
}
