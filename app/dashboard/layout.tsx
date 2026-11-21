import { AdminDashboardShell } from "@/components/dashboard/admin-dashboard-shell";
import { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";

export const metadata: Metadata = {
  icons: {
    icon: '/images/logoIcon.ico',
    apple: '/images/logoIcon.ico',
    shortcut: '/images/logoIcon.ico'
  },
  title: "ConvitePlus | Admin",
  description: "Descubra eventos especiais e celebre cada momento com a ConvitePlus.",
};

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <AdminDashboardShell>{children}</AdminDashboardShell>
    </Suspense>
  );
}
