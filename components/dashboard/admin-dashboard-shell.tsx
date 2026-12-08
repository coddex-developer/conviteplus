"use client";

import type { ReactNode } from "react";
import { AppShell } from "@/components/dashboard/app-shell";
import { shellNavigation } from "@/components/dashboard/app-shell-navigation";
import { AdminNotificationBell } from "@/components/dashboard/admin-notification-bell";

export function AdminDashboardShell({ children }: { children: ReactNode }) {
  return <AppShell role="admin" navigation={shellNavigation("admin")} profile={{ name: "Administrador" }} notifications={<AdminNotificationBell />}>
    {children}
  </AppShell>;
}
