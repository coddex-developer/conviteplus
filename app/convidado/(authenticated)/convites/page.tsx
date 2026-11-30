import { GuestDashboardClient } from "@/components/guest/guest-dashboard-client";
import { hasValidGuestSession } from "@/lib/guest-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageSpinner } from "@/components/ui/page-spinner";

async function Invitations() {
  if (!(await hasValidGuestSession())) redirect("/convidado/entrar");
  return <GuestDashboardClient view="events" />;
}
export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando convites" />}><Invitations /></Suspense>;
}
