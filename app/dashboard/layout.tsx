import { AdminDashboardShell } from "@/components/dashboard/admin-dashboard-shell";
import type { ReactNode } from "react";
import { Suspense } from "react";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <AdminDashboardShell>{children}</AdminDashboardShell>
    </Suspense>
  );
}
