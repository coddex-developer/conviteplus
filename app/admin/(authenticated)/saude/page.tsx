import { redirect } from "next/navigation";
import { DatabaseHealthClient } from "@/components/dashboard/database-health-client";
import { hasValidAdminSession } from "@/lib/admin-auth";

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <DatabaseHealthClient />;
}
