import PlanDB from "@/models/PlanDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";

export async function getBillingCatalog() {
  const mode = await mercadoPagoActiveMode();
  const offers = await PlanDB.find({
    available: true,
    deletedAt: null,
    purchaseKind: { $in: ["monthly", "package"] },
    peoplePerEvent: { $gt: 0 },
    priceCents: { $gt: 0 },
  }).sort({ purchaseKind: 1, priceCents: 1 }).lean();
  return {
    mode,
    monthly: offers.filter((offer) => offer.purchaseKind === "monthly"),
    packages: offers.filter((offer) => offer.purchaseKind === "package"),
  };
}
