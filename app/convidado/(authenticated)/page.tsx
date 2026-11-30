import { GuestDashboardClient } from "@/components/guest/guest-dashboard-client";
import { hasValidGuestSession } from "@/lib/guest-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

export default function GuestDashboardPage() {
  return (
    <Suspense
      fallback={<PageSpinner label="Verificando sessão do convidado" />}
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
