import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import dbConnect from "@/lib/mongodb";
import { getGuestSessionFromCookies } from "@/lib/guest-auth";
import GuestAccountDB from "@/models/GuestAccountDB";
import EventTicketDB from "@/models/EventTicketDB";
import EventDB from "@/models/EventDB";
import { PageSpinner } from "@/components/ui/page-spinner";
import TicketOrderHistory, { type OrderHistoryRow } from "@/components/ticket-order-history";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import { marketplaceSettings } from "@/lib/ticketing/marketplace";
import TicketWalletActions from "@/components/guest/ticket-wallet-actions";

type TicketRow = { _id: unknown; eventId: unknown; orderId?: unknown;seatNumber?:number; status: "reserved" | "issued" | "used" | "cancelled" };
type EventRow = { _id: unknown; eventName?: string; dateOfEvent?: string; timeOfEvent?: string };
const labels = { reserved: "Aguardando pagamento ou conciliação", issued: "Válido", used: "Utilizado", cancelled: "Cancelado" };
async function Content() {
  if (process.env.TICKETING_EXPERIMENTAL !== "true") notFound();
  const identity = await getGuestSessionFromCookies();
  if (!identity) redirect("/convidado/entrar");
  await dbConnect();
  const verified = await GuestAccountDB.exists({ _id: identity.accountId, active: { $ne: false }, emailVerified: true });
  const tickets = verified ? await EventTicketDB.find({ accountId: identity.accountId }).select("_id eventId status orderId seatNumber").sort({ _id: -1 }).limit(100).lean<TicketRow[]>() : [];
  const events = tickets.length ? await EventDB.find({ _id: { $in: tickets.map((ticket: TicketRow) => ticket.eventId) }, published: true, archivedAt: null }).select("_id eventName dateOfEvent timeOfEvent").lean<EventRow[]>() : [];
  const byId = new Map(events.map((event: EventRow) => [String(event._id), event] as const));
  const history = verified ? await EventTicketOrderDB.find({ accountId: identity.accountId, mode: "test" }).select("_id status grossCents feeCents financialReview reviewReason refundedCents lastVerifiedAt createdAt expiresAt paymentId refundState refundReason netCents providerFeeCents releaseStatus releaseAt").sort({ _id: -1 }).limit(50).lean<OrderHistoryRow[]>() : [];
  const blockedOrders = new Set(history.filter(row=>row.financialReview || row.status !== "approved").map(row=>String(row._id)));
  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-7">
    <Link href="/convidado" className="text-sm font-semibold text-app-brand-ink">Voltar ao início</Link>
    <h1 className="font-heading text-2xl font-bold">Meus ingressos</h1>
    <p className="text-sm text-app-ink-muted">Consulte seus ingressos e os respectivos estados. Nunca compartilhe seu código de entrada.</p>
    {!verified ? <p className="rounded-xl border border-app-line bg-app-surface p-4">Verifique o e-mail da sua conta para acessar seus ingressos.</p> : !tickets.length ? <p className="rounded-xl border border-app-line bg-app-surface p-4">Você ainda não possui ingressos.</p> : <section className="grid gap-3 sm:grid-cols-2">
      {tickets.map((ticket: TicketRow) => { const event = byId.get(String(ticket.eventId)); return <article key={String(ticket._id)} className="space-y-3 rounded-2xl border border-app-line bg-app-surface p-4 shadow-app-sm">
        <h2 className="font-heading text-lg font-semibold">{event?.eventName || "Evento indisponível"}</h2>
        {ticket.orderId&&<p className="text-xs">Ingresso {ticket.seatNumber??1}</p>}<p className="text-sm font-medium">{ticket.orderId && blockedOrders.has(String(ticket.orderId)) && ticket.status === "issued" ? "Acesso suspenso · conciliação" : labels[ticket.status] ?? "Indisponível"}</p>
        {ticket.status === "issued" && event && (!ticket.orderId || !blockedOrders.has(String(ticket.orderId))) && <TicketWalletActions eventId={String(ticket.eventId)} ticketId={String(ticket._id)} paid={Boolean(ticket.orderId)} />}
      </article>; })}
    </section>}
    <TicketOrderHistory rows={history} role="guest" canReconcile={Boolean(marketplaceSettings())} />
  </main>;
}
export default function Page() {
  return <Suspense fallback={<PageSpinner label="Carregando ingressos" />}><Content /></Suspense>;
}
