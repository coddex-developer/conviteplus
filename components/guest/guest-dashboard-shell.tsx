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
  return (
    <AppThemeBoundary><GuestSettingsProvider account={account}>
      <div className="app-scope flex min-h-screen flex-col bg-app-canvas text-app-ink">
        <GuestDashboardNavigation ticketingEnabled={(await ticketValue("TICKETING_EXPERIMENTAL")) === "true"} />
        <div data-dashboard-content className="flex-1 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>
        <GuestDashboardFooter />
      </div>
    </GuestSettingsProvider></AppThemeBoundary>
  );
}
