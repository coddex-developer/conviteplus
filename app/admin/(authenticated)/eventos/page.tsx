import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Settings2 } from "lucide-react";
import { listFeatures } from "@/lib/feature-flags";
import { AdminFeatureControls } from "@/components/dashboard/admin-feature-controls";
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

  const features = (await listFeatures()).filter(feature => feature.key === "inviteEditor" || feature.key === "individualInvitations");
  return <>
    <div className="mx-auto w-full max-w-7xl px-4 pt-5 sm:px-6 lg:px-8">
      <details className="rounded-app-xl border border-app-line bg-app-surface p-4">
        <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 font-heading font-semibold text-app-ink">
          <Settings2 aria-hidden="true" className="size-5 text-app-brand-ink" /> Ajustes gerais dos eventos
        </summary>
        <p className="mb-3 text-sm text-app-ink-muted">Controle a disponibilidade do editor visual e dos convites individuais em toda a plataforma.</p>
        <AdminFeatureControls features={features} />
      </details>
    </div>
    <DashboardClient />
  </>;
}
