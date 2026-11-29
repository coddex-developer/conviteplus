import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { listFeatures } from "@/lib/feature-flags";
import { AdminFeatureControls } from "@/components/dashboard/admin-feature-controls";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <main className="premium-page max-w-4xl space-y-5 p-6"><PageHeader eyebrow="Sistema" title="Funcionalidades" description="Ative ou desative recursos da plataforma com auditoria." /><AdminFeatureControls features={await listFeatures()} /></main>;
}
