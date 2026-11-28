import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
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

async function AdminShell({ children }: { children: ReactNode }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  return <AdminDashboardShell>{children}</AdminDashboardShell>;
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-6 text-sm" role="status">Verificando acesso…</p>}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
