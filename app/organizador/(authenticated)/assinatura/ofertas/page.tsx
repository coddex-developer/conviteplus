import { BackLink } from "@/components/ui/back-link";
import { AppPage } from "@/components/ui/app-surfaces";
import { Suspense } from "react";
import { CheckoutCatalog } from "@/components/billing/checkout-catalog";
import { PageSpinner } from "@/components/ui/page-spinner";
import { requireOrganizerPage } from "@/lib/organizer-page";
type Props = { searchParams: Promise<{tipo?: string}> };
async function Offers({searchParams}:Props) {
  await requireOrganizerPage();
  const {tipo}=await searchParams;
  return <AppPage as="section" className="mx-auto max-w-6xl space-y-4"><BackLink href="/organizador/assinatura">Voltar à assinatura e créditos</BackLink><CheckoutCatalog initialType={tipo==="creditos"?"package":tipo==="mensal"?"monthly":undefined}/></AppPage>;
}
export default function Page(props:Props){return <Suspense fallback={<PageSpinner label="Carregando ofertas"/>}><Offers {...props}/></Suspense>;}
