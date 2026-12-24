import { ProfileProvider } from "@/components/profile-switch";
import { hasLinkedProfile } from "@/lib/profile-switch";
import { AppThemeBoundary } from "@/components/ui/app-theme-server";
import { ticketValue } from "@/lib/ticketing/settings";
import type { ReactNode } from "react";
import { GuestDashboardNavigation } from "@/components/guest/guest-dashboard-navigation";
import { GuestSettingsProvider } from "@/components/guest/contexts/GuestSettingsContext";
import type { guestAccountForClient } from "@/lib/guest-account";

export async function GuestDashboardShell({ subjectId, account, children }: {
  subjectId: string;
  account: ReturnType<typeof guestAccountForClient>;
  children: ReactNode;
}) {
  const linked = account.emailVerified && account.email ? await hasLinkedProfile("guest", account.email) : false;
  return <AppThemeBoundary><ProfileProvider role="guest" subjectId={subjectId} linked={linked}><GuestSettingsProvider account={account}>
    <GuestDashboardNavigation ticketingEnabled={(await ticketValue("TICKETING_EXPERIMENTAL")) === "true"}>
      {children}
    </GuestDashboardNavigation>
  </GuestSettingsProvider></ProfileProvider></AppThemeBoundary>;
}
