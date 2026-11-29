import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { GuestDashboardShell } from "@/components/guest/guest-dashboard-shell";
import { getGuestAccount, guestAccountForClient } from "@/lib/guest-account";
import { getGuestSessionFromCookies } from "@/lib/guest-auth";

export default function GuestLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-4 text-sm text-muted-foreground" role="status">Carregando sua área…</p>}>
      <GuestShell>{children}</GuestShell>
    </Suspense>
  );
}

async function GuestShell({ children }: { children: ReactNode }) {
  const session = await getGuestSessionFromCookies();
  if (!session) redirect("/convidado/entrar");

  const account = await getGuestAccount(session.accountId);
  if (!account) redirect("/convidado/entrar");

  return <GuestDashboardShell account={guestAccountForClient(account)}>{children}</GuestDashboardShell>;
}
