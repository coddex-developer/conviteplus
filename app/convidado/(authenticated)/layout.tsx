import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { GuestDashboardFooter } from "@/components/guest/guest-dashboard-footer";
import { GuestDashboardNavigation } from "@/components/guest/guest-dashboard-navigation";
import { GuestSettingsProvider } from "@/components/guest/contexts/GuestSettingsContext";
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

  return (
    <GuestSettingsProvider account={guestAccountForClient(account)}>
      <div className="app-scope flex min-h-screen flex-col bg-app-canvas text-app-ink">
        <GuestDashboardNavigation />
        <div className="flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
        <GuestDashboardFooter />
      </div>
    </GuestSettingsProvider>
  );
}
