import { Suspense } from "react";
import { CheckoutCatalog } from "@/components/billing/checkout-catalog";
import { PageSpinner } from "@/components/ui/page-spinner";
import { requireOrganizerPage } from "@/lib/organizer-page";
type Props = { searchParams: Promise<{tipo?: string}> };
async function Offers({searchParams}:Props) {
  await requireOrganizerPage();
  const {tipo}=await searchParams;
  return <div className="mx-auto max-w-6xl"><CheckoutCatalog initialType={tipo==="creditos"?"package":tipo==="mensal"?"monthly":undefined}/></div>;
}
export default function Page(props:Props){return <Suspense fallback={<PageSpinner label="Carregando ofertas"/>}><Offers {...props}/></Suspense>;}
