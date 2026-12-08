import { AppThemeBoundary } from "@/components/ui/app-theme-server";
import { ticketValue } from "@/lib/ticketing/settings";
import type { ReactNode } from "react";
import { GuestDashboardFooter } from "@/components/guest/guest-dashboard-footer";
import { GuestDashboardNavigation } from "@/components/guest/guest-dashboard-navigation";
import { GuestSettingsProvider } from "@/components/guest/contexts/GuestSettingsContext";
import type { guestAccountForClient } from "@/lib/guest-account";

export async function GuestDashboardShell({ account, children }: {
  account: ReturnType<typeof guestAccountForClient>;
  children: ReactNode;
}) {
  return <AppThemeBoundary><GuestSettingsProvider account={account}>
    <GuestDashboardNavigation ticketingEnabled={(await ticketValue("TICKETING_EXPERIMENTAL")) === "true"} footer={<GuestDashboardFooter />}>
      {children}
    </GuestDashboardNavigation>
  </GuestSettingsProvider></AppThemeBoundary>;
}
