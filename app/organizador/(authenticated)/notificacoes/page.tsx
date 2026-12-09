import Link from "next/link";
import BillingLedgerDB from "@/models/BillingLedgerDB";
import { mercadoPagoActiveMode } from "@/lib/mercado-pago";
import { formatBrl } from "@/lib/billing-display";
import { MarkRsvpNoticesRead } from "@/components/organizer/mark-rsvp-notices-read";
import { groupNotices, NoticeDay, NoticeEmpty, NoticeRow, type NoticeTone } from "@/components/ui/notification-feed";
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
  type Entry = { id: string; category: string; date: Date; tone: NoticeTone; title: string; description: string; href: string; unread: boolean; pending?: boolean };
  const entries: Entry[] = [
    ...events.map((event): Entry => ({
      id: "request-" + String(event.requestId), category: "pedidos", date: event.date, tone: "request",
      title: "Nova solicitação de participação", description: `${event.guestName || "Convidado"} · ${event.eventName}`,
      href: `/organizador/eventos/${event._id}/confirmacoes`, unread: false, pending: true,
    })),
    ...billingNotices.map((row): Entry => ({
      id: "billing-" + String(row._id), category: "assinatura", date: row.createdAt, tone: "billing",
      title: "Pagamento da assinatura confirmado",
      description: `${typeof row.metadata?.planName === "string" ? row.metadata.planName + " · " : ""}${formatBrl(row.amountCents)}`,
      href: "/organizador/assinatura", unread: !row.organizerReadAt,
    })),
    ...responses.map((row): Entry => ({
      id: "activity-" + String(row._id), category: "convidados", date: row.createdAt, tone: "activity",
      title: `${row.guestName} · ${names.get(String(row.eventId)) ?? "Evento"}`,
      description: row.changes.map((change: RSVPChange) => `${labels[change.field] ?? (change.field === "status" ? "Resposta" : change.field)}: ${change.field === "giftReserved" || change.field === "giftReleased" ? String(change.to) : labels[String(change.to)] ?? String(change.to)}`).join(" · "),
      href: `/organizador/eventos/${row.eventId}/${row.changes.some((change: RSVPChange) => change.field === "giftReserved" || change.field === "giftReleased") ? "presentes" : "confirmacoes"}`,
      unread: !row.organizerReadAt,
    })),
  ];
  const visible = entries.filter(entry => (type === "todas" || entry.category === type) && (!unread || entry.unread || entry.pending));
  return (
    <AppPage as="section" className="space-y-5">
      <PageHeader title="Notificações" description="Acompanhe as atualizações da sua conta e dos seus eventos." />
      <nav aria-label="Assunto das notificações" className="flex flex-wrap gap-2">{[["todas", "Todas"], ["pedidos", "Pedidos"], ["convidados", "Convidados"], ["assinatura", "Assinatura"]].map(([value, label]) => <Link key={value} href={href(value)} aria-current={type === value ? "page" : undefined} className={buttonVariants({ variant: type === value ? "secondary" : "outline" })}>{label}</Link>)}</nav>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <nav aria-label="Leitura das notificações" className="flex flex-wrap gap-3 text-sm"><Link href={href(type, false)} aria-current={!unread ? "page" : undefined} className={!unread ? "font-semibold text-primary underline" : "text-muted-foreground"}>Todas</Link><Link href={href(type, true)} aria-current={unread ? "page" : undefined} className={unread ? "font-semibold text-primary underline" : "text-muted-foreground"}>Não lidas e pedidos pendentes</Link></nav>
        <div className="flex flex-wrap gap-2">
          {(type === "todas" || type === "convidados") && <MarkRsvpNoticesRead ids={responses.filter(row => !row.organizerReadAt).map(row => String(row._id))} />}
          {(type === "todas" || type === "assinatura") && <MarkRsvpNoticesRead kind="billing" ids={billingNotices.filter(row => !row.organizerReadAt).map(row => String(row._id))} />}
        </div>
      </div>
      {visible.length === 0 ? <NoticeEmpty /> : groupNotices(visible, entry => entry.date).map(group => <NoticeDay key={group.key} date={group.date}>{group.items.map(entry => <Link key={entry.id} href={entry.href} className="block transition hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-primary"><NoticeRow tone={entry.tone} title={entry.title} description={entry.description} date={entry.date} unread={entry.unread} chevron>{entry.pending && <span className="text-xs font-medium text-app-warning-ink">Aguardando decisão</span>}</NoticeRow></Link>)}</NoticeDay>)}
      <p className="text-xs text-muted-foreground">Até 30 pedidos pendentes, 50 atividades e 30 atualizações de assinatura. Consulte o evento ou o histórico de pagamentos para ver os demais registros.</p>
    </AppPage>
  );
}
