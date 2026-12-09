import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { AppThemeBoundary } from "@/components/ui/app-theme-server";
import { ControlContracts } from "../control-contracts";
export const metadata = { title: "Contratos de controles | ConvitePlus", robots: { index: false, follow: false } };
async function ContractsContent() {
  await connection();
  if (process.env.VERCEL_ENV === "production" || (process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview")) notFound();
  return <AppThemeBoundary><ControlContracts/></AppThemeBoundary>;
}
export default function ContractsPage() { return <Suspense fallback={<p role="status">Carregando controles…</p>}><ContractsContent/></Suspense>; }
