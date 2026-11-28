
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { formatBrl, subscriptionStatus } from "@/lib/billing-display";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { formatDateTimeInTimeZone } from "@/lib/timezone";
import EventDB from "@/models/EventDB";
import SubscriptionDB from "@/models/SubscriptionDB";

export default async function Page() {
  const { organizationId } = await requireOrganizerPage();
  const [row, used] = await Promise.all([
    SubscriptionDB.findOne({ organizationId }).lean(),
    EventDB.countDocuments({ organizationId, archivedAt: null }),
  ]);
  return <section className="space-y-5">
    <h1 className="font-heading text-3xl font-semibold">Assinatura</h1>
    <article className="space-y-2 rounded-app-xl border border-app-line bg-app-surface p-5">
      <h2 className="font-heading text-xl font-semibold">{row?.planName ?? "Sem assinatura vinculada"}</h2>
      {row && <>
        <p>{subscriptionStatus(row)} · {formatBrl(row.priceCents)}</p>
        <p className="text-sm text-app-ink-muted">Vencimento em {formatDateTimeInTimeZone(row.expiresAt)}</p>
        <p className="text-sm">Eventos ativos <strong>{used} de {row.maxActiveEvents}</strong></p>
      </>}
    </article>
    <div className="flex flex-wrap gap-2">
      <Link href="/organizador/assinatura/pagamentos" className={buttonVariants({ variant: "outline" })}>Histórico de pagamentos</Link>
      <Link href="/organizador/ajuda" className={buttonVariants({ variant: "ghost" })}>Falar sobre minha assinatura</Link>
    </div>
  </section>;
}
