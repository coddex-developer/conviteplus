import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { PageSpinner } from "@/components/ui/page-spinner";
import { GuestWalletView } from "@/components/guest/guest-wallet-view";
import { getGuestWallet } from "@/features/guest";

async function Content() {
  const result = await getGuestWallet();
  if (result.kind === "disabled") notFound();
  if (result.kind === "unauthenticated") redirect("/convidado/entrar");
  return <GuestWalletView wallet={result.wallet} />;
}
export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando ingressos" />}><Content /></Suspense>;
}
