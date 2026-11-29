import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { listFeatures } from "@/lib/feature-flags";
import { AdminFeatureControls } from "@/components/dashboard/admin-feature-controls";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <main className="mx-auto max-w-4xl space-y-5 p-6"><h1 className="font-heading text-3xl font-semibold">Funcionalidades</h1><AdminFeatureControls features={await listFeatures()} /></main>;
}
