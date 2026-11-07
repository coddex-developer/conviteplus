import { AdminCloudinarySettingsClient } from "@/components/dashboard/admin-cloudinary-settings-client";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default function CloudinarySettingsPage() {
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
      <AuthenticatedCloudinarySettings />
    </Suspense>
  );
}

async function AuthenticatedCloudinarySettings() {
  if (!(await hasValidAdminSession())) redirect("/login");
  return <AdminCloudinarySettingsClient />;
}
