import { GuestDashboardClient } from "@/components/guest/guest-dashboard-client";
import { hasValidGuestSession } from "@/lib/guest-auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";

async function Invitations() {
  if (!(await hasValidGuestSession())) redirect("/convidado/entrar");
  return <GuestDashboardClient view="events" />;
}
export default function Page() {
  return <Suspense fallback={<p className="p-5 text-sm" role="status">Carregando convites…</p>}><Invitations /></Suspense>;
}
