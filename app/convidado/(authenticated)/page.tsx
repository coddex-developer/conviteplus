import { GuestDashboardClient } from "@/components/guest/guest-dashboard-client";
import { hasValidGuestSession } from "@/lib/guest-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

export default function GuestDashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center px-4">
          <p className="text-sm text-muted-foreground" role="status">
            Verificando sua sessão...
          </p>
        </main>
      }
    >
      <AuthenticatedGuestDashboard />
    </Suspense>
  );
}

async function AuthenticatedGuestDashboard() {
  if (!(await hasValidGuestSession())) {
    redirect("/convidado/entrar");
  }
  return <GuestDashboardClient />;
}
