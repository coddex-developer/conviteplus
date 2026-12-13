import { notFound } from "next/navigation";
import { requireOrganizerPage } from "@/lib/organizer-page";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import { PaymentStatus } from "@/components/billing/payment-status";
import { mercadoPagoPaymentId } from "@/lib/checkout-return";
import { isSellerOwner } from "@/lib/ticketing/marketplace";

export default async function Page({ params, searchParams }: {
  params: Promise<{ orderId: string }>;
  searchParams: Promise<{ payment_id?: string | string[]; collection_id?: string | string[] }>;
}) {
  const [scope, { orderId }, query] = await Promise.all([requireOrganizerPage(), params, searchParams]);
  if (!/^[a-f0-9]{24}$/i.test(orderId)) notFound();
  const [order, canManageCheckout] = await Promise.all([CheckoutOrderDB.exists({ _id: orderId, organizationId: scope.organizationId }), isSellerOwner(scope)]);
  if (!order) notFound();
  const hint = [query.payment_id, query.collection_id].find((value): value is string =>
    typeof value === "string" && mercadoPagoPaymentId.test(value));
  return (
    <section className="mx-auto max-w-2xl py-4">
      <PaymentStatus orderId={orderId} paymentId={hint} canManageCheckout={canManageCheckout} />
    </section>
  );
}
