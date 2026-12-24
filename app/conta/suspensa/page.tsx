import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { suspendedIdentity, suspendedPath } from "@/lib/suspended-session";
import { SuspendedAccountSupport } from "@/components/support/suspended-account-support";
import { PageSpinner } from "@/components/ui/page-spinner";

export const metadata = { title: "Conta suspensa | ConvitePlus", robots: { index: false, follow: false } };

async function Support({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const role = tipo === "organizer" ? "organizer" : "guest";
  if (await suspendedIdentity(await cookies(), role)) redirect(suspendedPath(role));
  return <SuspendedAccountSupport initialRole={role} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando atendimento" />}><Support searchParams={searchParams} /></Suspense>;
}
