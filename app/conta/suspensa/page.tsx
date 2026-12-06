import { Suspense } from "react";
import { SuspendedAccountSupport } from "@/components/support/suspended-account-support";
import { PageSpinner } from "@/components/ui/page-spinner";

export const metadata = { title: "Conta suspensa | ConvitePlus", robots: { index: false, follow: false } };

async function Support({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return <SuspendedAccountSupport initialRole={tipo === "organizer" ? "organizer" : "guest"} />;
}

export default function Page({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  return <Suspense fallback={<PageSpinner label="Carregando atendimento" />}><Support searchParams={searchParams} /></Suspense>;
}
