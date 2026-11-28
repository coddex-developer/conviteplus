
import Link from "next/link";
import { PaymentHistory } from "@/components/billing/payment-history";
import { requireOrganizerPage } from "@/lib/organizer-page";
export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string }> }) {
  const { organizationId } = await requireOrganizerPage();
  const { antes } = await searchParams;
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  return <section className="space-y-4">
    <Link href="/organizador/assinatura" className="text-sm underline underline-offset-4">Voltar à assinatura</Link>
    <h1 className="font-heading text-3xl font-semibold">Histórico de pagamentos</h1>
    <PaymentHistory href="/organizador/assinatura/pagamentos" organizationId={organizationId} before={before} />
  </section>;
}
