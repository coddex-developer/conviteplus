import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AdminOverview } from "@/components/dashboard/admin-overview";
import { PageSpinner } from "@/components/ui/page-spinner";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getCommercialSummary } from "@/lib/admin-commercial-sales";
import dbConnect from "@/lib/mongodb";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import SupportTicketDB from "@/models/SupportTicketDB";

type Props = { searchParams: Promise<{ periodo?: string | string[] }> };

async function Dashboard({ searchParams }: Props) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { periodo } = await searchParams;
  if (periodo === "7" || periodo === "30" || periodo === "90") {
    redirect(`/admin/marketing/audiencia?periodo=${periodo}`);
  }
  const now = new Date();
  const connection = dbConnect();
  const [payments, tickets, emails, summary] = await Promise.all([
    connection.then(() => CheckoutChargeDB.countDocuments({ mode: "production", status: "in_mediation" })).catch(() => null),
    connection.then(() => SupportTicketDB.countDocuments({ status: "open" })).catch(() => null),
    connection.then(() => NotificationOutboxDB.countDocuments({ mode: "production", status: "uncertain" })).catch(() => null),
    getCommercialSummary(now).catch(() => null),
  ]);
  return <AdminOverview now={now} payments={payments} tickets={tickets} emails={emails} summary={summary} />;
}

export default function Page({ searchParams }: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando visão geral" />}><Dashboard searchParams={searchParams} /></Suspense>;
}
