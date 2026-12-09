"use client";

import type { ReactNode } from "react";
import { AppShell } from "@/components/dashboard/app-shell";
import { shellNavigation } from "@/components/dashboard/app-shell-navigation";
import { GuestNotificationBell } from "@/components/guest/guest-notification-bell";
import { useGuestSettings } from "@/components/guest/contexts/GuestSettingsContext";

export function GuestDashboardNavigation({ ticketingEnabled = false, children, footer }: { ticketingEnabled?: boolean; children: ReactNode; footer?: ReactNode }) {
  const { account } = useGuestSettings();
  return <AppShell role="guest" navigation={shellNavigation("guest", { ticketingEnabled })} profile={{ name: account.name || "Convidado", email: account.email, picture: account.googlePicture }} notifications={<GuestNotificationBell />} footer={footer}>
    {children}
  </AppShell>;
}
