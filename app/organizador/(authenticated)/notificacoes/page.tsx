import Link from "next/link";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { formatBrl } from "@/lib/billing-display";
import { MarkRsvpNoticesRead } from "@/components/organizer/mark-rsvp-notices-read";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/date-format";
import { requireOrganizerPage } from "@/lib/organizer-page";
import type { RSVPChange } from "@/lib/rsvp-change-notification";
import EventDB from "@/models/EventDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page() {
  const scope = await requireOrganizerPage();
  const events = await EventDB.aggregate<{ _id: string; eventName: string; date: Date; guestName: string; requestId: string }>([
    { $match: { organizationId: scope.organizationId, archivedAt: null } },
    { $lookup: {
      from: ParticipationRequestDB.collection.name,
      localField: "_id",
      foreignField: "eventId",
      pipeline: [{ $match: { status: "pending" } }, { $sort: { createdAt: -1 } }, { $limit: 30 }],
      as: "pending",
    } },
    { $unwind: "$pending" },
    { $sort: { "pending.createdAt": -1, "pending._id": -1 } },
    { $limit: 30 },
    { $project: { eventName: 1, date: "$pending.createdAt", guestName: "$pending.guestName", requestId: "$pending._id" } },
  ]);
  const ownedEvents = await EventDB.find({ organizationId: scope.organizationId, archivedAt: null }).select("eventName").lean();
  const names = new Map(ownedEvents.map(event => [String(event._id), event.eventName]));
  const responses = await RSVPChangeNotificationDB.find({ eventId: { $in: ownedEvents.map(event => event._id) } }).sort({ createdAt: -1 }).limit(50).lean();
  const billingNotices = await BillingLedgerDB.find({organizationId:scope.organizationId, kind:"subscription_renewed", mode:await mercadoPagoActiveMode(), state:"active"}).sort({createdAt:-1}).limit(30).lean();
  const labels: Record<string, string> = { confirmed: "Vai participar", maybe: "Talvez", declined: "Não vai", pending: "Pendente", companionCount: "Acompanhantes", childCompanionCount: "Crianças", giftReserved: "Presente reservado", giftReleased: "Reserva liberada", name: "Nome", phone: "Telefone" };
  return (
    <section className="space-y-5">
      <PageHeader eyebrow="Atualizações" title="Notificações" description="Acompanhe assinaturas, respostas, reservas de presentes e pedidos de participação." />
      <div id="assinatura" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Assinatura</h2><MarkRsvpNoticesRead kind="billing" ids={billingNotices.filter(row => !row.organizerReadAt).map(row => String(row._id))} /></div>
        {billingNotices.length ? <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">{billingNotices.map(row => <li key={String(row._id)} className={row.organizerReadAt ? "" : "bg-app-brand-soft/30"}><Link href="/organizador/assinatura" className="block p-4 hover:bg-app-surface-muted"><p className="font-semibold">Pagamento da assinatura confirmado</p><p className="mt-1 text-sm text-app-ink-muted">{typeof row.metadata?.planName === "string" ? row.metadata.planName + " · " : ""}{formatBrl(row.amountCents)}. Excelente escolha! Acompanhe a cobertura e os benefícios do seu plano.</p><p className="mt-1 text-xs text-app-ink-muted">{formatDateTime(row.createdAt.toISOString())}</p></Link></li>)}</ul> : <EmptyState title="Nenhum aviso de assinatura" />}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Atividades dos convidados</h2><MarkRsvpNoticesRead ids={responses.filter(row => !row.organizerReadAt).map(row => String(row._id))} /></div>
      {responses.length === 0 ? <EmptyState title="Nenhuma atividade recente" /> : <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
        {responses.map(row => <li key={String(row._id)} className={row.organizerReadAt ? "" : "bg-app-brand-soft/30"}><Link href={`/organizador/eventos/${row.eventId}/${row.changes.some((change: RSVPChange) => change.field === "giftReserved" || change.field === "giftReleased") ? "presentes" : "confirmacoes"}`} className="block p-4 hover:bg-app-surface-muted"><p className="font-medium">{row.guestName} · {names.get(String(row.eventId))}</p><p className="text-sm text-app-ink-muted">{row.changes.map((change: RSVPChange) => `${labels[change.field] ?? (change.field === "status" ? "Resposta" : change.field)}: ${change.field === "giftReserved" || change.field === "giftReleased" ? String(change.to) : labels[String(change.to)] ?? String(change.to)}`).join(" · ")}</p><p className="text-xs text-app-ink-muted">{formatDateTime(row.createdAt.toISOString())}</p></Link></li>)}
      </ul>}
      <h2 className="text-lg font-semibold">Pedidos de participação</h2>
      {events.length === 0 ? <EmptyState title="Nenhum pedido pendente" /> : (
        <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
          {events.map((event) => (
            <li key={String(event.requestId)}>
              <Link href={`/organizador/eventos/${event._id}/confirmacoes`} className="block p-4 hover:bg-app-surface-muted">
                <p className="font-medium">{event.guestName || "Convidado"} · {event.eventName}</p>
                <p className="text-sm text-app-ink-muted">{formatDateTime(event.date.toISOString())}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
