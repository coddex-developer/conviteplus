import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import DashboardClient from "../dashboard-client";
import { PageSpinner } from "@/components/ui/page-spinner";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando acesso" />}
    >
      <AuthenticatedDashboard />
    </Suspense>
  );
}

async function AuthenticatedDashboard() {
  if (!(await hasValidAdminSession())) {
    redirect("/admin/entrar");
  }

  return <DashboardClient />;
}
