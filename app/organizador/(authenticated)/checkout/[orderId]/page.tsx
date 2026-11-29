import { notFound } from "next/navigation";
import { requireOrganizerPage } from "@/lib/organizer-page";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import { PaymentStatus } from "@/components/billing/payment-status";

export default async function Page({ params }: { params: Promise<{ orderId: string }> }) {
  const [scope, { orderId }] = await Promise.all([requireOrganizerPage(), params]);
  if (!/^[a-f0-9]{24}$/i.test(orderId)) notFound();
  const order = await CheckoutOrderDB.exists({ _id: orderId, organizationId: scope.organizationId });
  if (!order) notFound();
  return (
    <section className="mx-auto max-w-2xl py-4">
      <PaymentStatus orderId={orderId} />
    </section>
  );
}
