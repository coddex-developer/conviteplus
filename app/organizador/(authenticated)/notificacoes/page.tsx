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
import { AppPage } from "@/components/ui/app-surfaces";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; leitura?: string }> }) {
  const raw = await searchParams;
  const type = typeof raw.tipo === "string" && ["pedidos", "convidados", "assinatura"].includes(raw.tipo) ? raw.tipo : "todas";
  const unread = raw.leitura === "nao-lidas";
  const href = (nextType: string, nextUnread = unread) => { const params = new URLSearchParams(); if (nextType !== "todas") params.set("tipo", nextType); if (nextUnread) params.set("leitura", "nao-lidas"); return "/organizador/notificacoes" + (params.size ? "?" + params.toString() : ""); };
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
  const responses = await RSVPChangeNotificationDB.find({ eventId: { $in: ownedEvents.map(event => event._id) }, ...(unread ? { organizerReadAt: null } : {}) }).sort({ organizerReadAt: 1, createdAt: -1 }).limit(50).lean();
  const billingNotices = await BillingLedgerDB.find({organizationId:scope.organizationId, kind:"subscription_renewed", mode:await mercadoPagoActiveMode(), state:"active", ...(unread ? { organizerReadAt: null } : {})}).sort({organizerReadAt:1,createdAt:-1}).limit(30).lean();
  const labels: Record<string, string> = { confirmed: "Vai participar", maybe: "Talvez", declined: "Não vai", pending: "Pendente", companionCount: "Acompanhantes", childCompanionCount: "Crianças", giftReserved: "Presente reservado", giftReleased: "Reserva liberada", name: "Nome", phone: "Telefone" };
  return (
    <AppPage as="section" className="space-y-5">
      <PageHeader eyebrow="Atualizações" title="Notificações" description="Acompanhe as atualizações da sua conta e dos seus eventos." />
      <nav aria-label="Assunto das notificações" className="flex flex-wrap gap-2">{[["todas", "Todas"], ["pedidos", "Pedidos de participação"], ["convidados", "Convidados"], ["assinatura", "Assinatura"]].map(([value, label]) => <Link key={value} href={href(value)} aria-current={type === value ? "page" : undefined} className={buttonVariants({ variant: type === value ? "secondary" : "outline" })}>{label}</Link>)}</nav>
      <nav aria-label="Leitura das notificações" className="flex flex-wrap gap-3 text-sm"><Link href={href(type, false)} aria-current={!unread ? "page" : undefined} className={!unread ? "font-semibold text-app-brand-ink underline" : "text-app-ink-muted underline"}>Todas as leituras</Link><Link href={href(type, true)} aria-current={unread ? "page" : undefined} className={unread ? "font-semibold text-app-brand-ink underline" : "text-app-ink-muted underline"}>Não lidas</Link></nav>
      {(type === "todas" || type === "pedidos") && <section className="space-y-3" aria-label="Pedidos pendentes">
      <h2 className="font-heading text-xl font-semibold">Pedidos de participação</h2><p className="text-sm text-app-ink-muted">Cada pedido precisa de uma decisão na página de confirmações do evento.</p>
      {events.length === 0 ? <EmptyState title="Nenhum pedido pendente" description="Você está em dia com os pedidos de participação." /> : (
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
      </section>}
      {(type === "todas" || type === "assinatura") && <div id="assinatura" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Assinatura</h2><MarkRsvpNoticesRead kind="billing" ids={billingNotices.filter(row => !row.organizerReadAt).map(row => String(row._id))} /></div>
        {billingNotices.length === 0 ? <EmptyState title={unread ? "Nenhuma atualização de assinatura não lida" : "Nenhuma atualização de assinatura"} /> : <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">{billingNotices.map(row => <li key={String(row._id)} className={row.organizerReadAt ? "" : "bg-app-brand-soft/30"}><Link href="/organizador/assinatura" className="block p-4 hover:bg-app-surface-muted"><p className="font-semibold">Pagamento da assinatura confirmado</p><p className="mt-1 text-sm text-app-ink-muted">{typeof row.metadata?.planName === "string" ? row.metadata.planName + " · " : ""}{formatBrl(row.amountCents)}. Acompanhe a cobertura e os benefícios do seu plano.</p><p className="mt-1 text-xs text-app-ink-muted">{formatDateTime(row.createdAt.toISOString())}</p></Link></li>)}</ul>}
      </div>}
      {(type === "todas" || type === "convidados") && <section className="space-y-3" aria-label="Atividades dos convidados"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Atividades dos convidados</h2><MarkRsvpNoticesRead ids={responses.filter(row => !row.organizerReadAt).map(row => String(row._id))} /></div>
      {responses.length === 0 ? <EmptyState title="Nenhuma atividade recente" /> : <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
        {responses.map(row => <li key={String(row._id)} className={row.organizerReadAt ? "" : "bg-app-brand-soft/30"}><Link href={`/organizador/eventos/${row.eventId}/${row.changes.some((change: RSVPChange) => change.field === "giftReserved" || change.field === "giftReleased") ? "presentes" : "confirmacoes"}`} className="block p-4 hover:bg-app-surface-muted"><p className="font-medium">{row.guestName} · {names.get(String(row.eventId))}</p><p className="text-sm text-app-ink-muted">{row.changes.map((change: RSVPChange) => `${labels[change.field] ?? (change.field === "status" ? "Resposta" : change.field)}: ${change.field === "giftReserved" || change.field === "giftReleased" ? String(change.to) : labels[String(change.to)] ?? String(change.to)}`).join(" · ")}</p><p className="text-xs text-app-ink-muted">{formatDateTime(row.createdAt.toISOString())}</p></Link></li>)}
      </ul>}

      </section>}
      <p className="text-xs text-app-ink-muted">Até 30 pedidos pendentes, 50 atividades e 30 atualizações de assinatura. Consulte o evento ou o histórico de pagamentos para ver os demais registros.</p>
    </AppPage>
  );
}
