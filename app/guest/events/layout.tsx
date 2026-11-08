import { GuestDashboardFooter } from "@/components/guest/guest-dashboard-footer";
import { GuestDashboardNavigation } from "@/components/guest/guest-dashboard-navigation";
import type { ReactNode } from "react";

export default function GuestEventsLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return (
    <div className="flex min-h-screen flex-col">
      <GuestDashboardNavigation />
      <div className="flex-1">{children}</div>
      <GuestDashboardFooter />
    </div>
  );
}
