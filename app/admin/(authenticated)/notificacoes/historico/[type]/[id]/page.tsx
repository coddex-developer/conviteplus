import { AdminNotificationDetailClient } from "@/components/dashboard/admin-notification-history-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

type Props = { params: Promise<{ type: string; id: string }> };

export default function AdminNotificationDetailPage({
  params,
}: Pick<Props, "params">) {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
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
