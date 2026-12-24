import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { GuestDashboardShell } from "@/components/guest/guest-dashboard-shell";
import { getGuestAccount, guestAccountForClient } from "@/lib/guest-account";
import { getGuestSessionFromCookies } from "@/lib/guest-auth";
import { PageSpinner } from "@/components/ui/page-spinner";

export default function GuestLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSpinner label="Carregando área do convidado" />}>
      <GuestShell>{children}</GuestShell>
    </Suspense>
  );
}

async function GuestShell({ children }: { children: ReactNode }) {
  const session = await getGuestSessionFromCookies();
  if (!session) redirect("/convidado/entrar");

  const account = await getGuestAccount(session.accountId);
  if (!account) redirect("/convidado/entrar");

  return <GuestDashboardShell subjectId={String(account._id)} account={guestAccountForClient(account)}>{children}</GuestDashboardShell>;
}
