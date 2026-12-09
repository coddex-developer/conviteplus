import Link from "next/link";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import { PageHeader } from "@/components/ui/page-header";
import { RichTextHtmlRenderer } from "@/components/ui/rich-text/rich-text-html-renderer";
import { TicketInfoPrint } from "@/components/guest/ticket-info-print";
import TicketOrderHistory from "@/components/ticket-order-history";
import TicketOrderReconcile from "@/components/ticket-order-reconcile";
import TicketResumeCheckout from "@/components/guest/ticket-resume-checkout";
import TicketWalletActions from "@/components/guest/ticket-wallet-actions";
import GoogleWalletCard from "@/components/guest/google-wallet-card";
import TicketPass from "@/components/guest/ticket-pass";
import TicketTransfer from "@/components/guest/ticket-transfer";
import type { GuestWallet, GuestWalletTicket } from "@/features/guest/domain/guest-wallet";
import { groupWalletTickets } from "@/features/guest/ui/guest-presentation";
import { formatDateTimeInTimeZone } from "@/lib/timezone";

function WalletWaitlists({ rows, title }: { rows: GuestWallet["waiting"]; title: string }) {
  return <AppSurface className="space-y-3 p-5"><h2 className="font-heading text-lg font-semibold">{title}</h2><p className="text-sm text-app-ink-muted">Ofertas de vagas têm prazo para confirmação. Abra o evento usando esta mesma conta.</p><ul className="divide-y divide-app-line">{[...rows].sort((a,b)=>Number(Boolean(b.offer))-Number(Boolean(a.offer))).map(row => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-words font-semibold">{row.eventName||"Evento da sua lista"}</p><p className="mt-1 text-sm text-app-ink-muted">{row.offer ? "Uma vaga reservada até " + formatDateTimeInTimeZone(row.offer.expiresAt) : row.status === "expired" ? "O prazo da última vaga terminou" : "Aguardando novas vagas"}</p></div><Link href={"/ingressos/" + row.eventId} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">{row.offer ? "Conferir vaga reservada" : "Consultar evento"}</Link></li>)}</ul></AppSurface>;
}

function WalletTicket({ ticket, wallet }: { ticket: GuestWalletTicket; wallet: GuestWallet }) {
  return <TicketPass appearance={ticket.appearance} title={ticket.lotName || "Ingresso"} subtitle={`Ingresso ${ticket.seatNumber}${ticket.paid ? " · pedido de compra" : " · gratuito"}`} status={ticket.status}>
    {ticket.usable ? <>
      <TicketWalletActions eventId={ticket.eventId} ticketId={ticket.id} paid={ticket.paid} />
      <details className="mt-4 border-t border-app-line pt-3"><summary className="min-h-11 cursor-pointer text-sm font-semibold">Informações, carteiras digitais e transferência</summary>
        <div className="mt-3 space-y-4">
          {ticket.showInformation && <>{ticket.lot && <RichTextHtmlRenderer value={ticket.lot.rich} fallback={ticket.lot.text} />}<RichTextHtmlRenderer value={ticket.description.rich} fallback={ticket.description.text} /><RichTextHtmlRenderer value={ticket.rules.rich} fallback={ticket.rules.text} /></>}
          <TicketInfoPrint title={ticket.printTitle} subtitle={ticket.subtitle ?? ""} information={ticket.printInformation} />
          {wallet.googleWalletReady && <GoogleWalletCard ticketId={ticket.id} />}
          {wallet.appleWalletReady && <div className="space-y-2"><a href={"/api/guest/tickets/" + encodeURIComponent(ticket.id) + "/apple-wallet"} className="inline-flex min-h-11 items-center rounded-xl border border-app-line px-3 text-sm font-semibold">Adicionar ao Apple Wallet</a><p className="text-xs text-app-ink-muted">Cartão informativo. O código de entrada fica disponível nesta carteira autenticada.</p></div>}
          {wallet.transfers && <TicketTransfer ticketId={ticket.id} />}
        </div>
      </details>
    </> : <p className="text-sm leading-6 text-app-ink-muted">{ticket.status === "Utilizado" ? "A entrada deste ingresso já foi registrada." : "O código de entrada não está disponível neste estado. Consulte o pedido ou fale com o organizador."}</p>}
    {ticket.support && <a href={ticket.support} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Falar com o organizador</a>}
  </TicketPass>;
}

export function GuestWalletView({ wallet }: { wallet: GuestWallet }) {
  const offers = wallet.waiting.filter(row => row.offer), waiting = wallet.waiting.filter(row => !row.offer);
  const pending = wallet.history.filter(row => row.financialReview || ["creating", "pending", "review"].includes(row.status));
  const pendingIds = new Set(pending.map(row => row._id));
  const history = wallet.history.filter(row => !pendingIds.has(row._id)).map(row => ({ ...row, createdAt: row.createdAt ? new Date(row.createdAt) : undefined, expiresAt: row.expiresAt ? new Date(row.expiresAt) : undefined, lastVerifiedAt: row.lastVerifiedAt ? new Date(row.lastVerifiedAt) : null, releaseAt: row.releaseAt ? new Date(row.releaseAt) : null }));
  const groups = groupWalletTickets(wallet.tickets, Date.parse(wallet.generatedAt ?? "1970-01-01T00:00:00Z"));
  const money = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
  return <AppPage className="space-y-7" data-guest-journey="wallet">
    <PageHeader eyebrow="Sua carteira" title="Meus ingressos" description="Encontre seu evento, acompanhe pagamentos e abra o código quando chegar à entrada."
      actions={<Link href="/convidado" className="inline-flex min-h-11 items-center rounded-xl border border-app-line bg-app-surface px-4 text-sm font-semibold">Voltar ao início</Link>} />
    {!wallet.verified ? <AppSurface className="space-y-3 p-5"><h2 className="font-semibold">Confirme seu e-mail para abrir a carteira</h2><p className="text-sm text-app-ink-muted">A confirmação protege seus ingressos e pedidos.</p><Link href="/convidado/conta/seguranca" className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink">Verificar meu e-mail</Link></AppSurface> : <>
      {pending.length > 0 && <section aria-labelledby="wallet-pending-title" className="space-y-3">
        <h2 id="wallet-pending-title" className="font-heading text-xl font-semibold">Pagamentos e pedidos em andamento</h2>
        <p className="text-sm text-app-ink-muted">Consulte o pedido existente antes de iniciar outra compra. A confirmação do pagamento vem do provedor.</p>
        <div className="grid gap-3 lg:grid-cols-2">{pending.map(order => <AppSurface as="article" key={order._id} className="space-y-3 border-app-warning p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><h3 className="min-w-0 break-words font-semibold">{order.eventName || "Pedido de ingressos"}</h3><p className="font-semibold tabular-nums">{money(order.grossCents)}</p></div>
          <p className="text-sm font-medium text-app-warning-ink">{order.financialReview || order.status === "review" ? "Pagamento em análise" : order.status === "creating" ? "Preparando o pagamento" : "Pagamento ainda não confirmado"}</p>
          {order.financialReview || order.status !== "pending" ? <p className="text-sm leading-6 text-app-ink-muted">Aguarde a conferência deste pedido. Não faça outro pagamento para os mesmos ingressos.</p> : order.expiresAt && wallet.canReconcile ? <TicketResumeCheckout orderId={order._id} expiresAt={order.expiresAt} /> : <p className="text-sm text-app-ink-muted">A retomada não está disponível agora. Consulte o estado do pedido ou o suporte.</p>}
          {wallet.canReconcile && <TicketOrderReconcile role="guest" orderId={order._id} />}
          <details className="text-xs text-app-ink-muted"><summary className="min-h-11 cursor-pointer">Referência para atendimento</summary><p className="break-all">Pedido {order._id}</p></details>
        </AppSurface>)}</div>
      </section>}
      {offers.length > 0 && <WalletWaitlists rows={offers} title="Vagas com prazo para confirmar" />}
      <section aria-labelledby="wallet-tickets-title" className="space-y-5">
        <div><h2 id="wallet-tickets-title" className="font-heading text-xl font-semibold">Ingressos por evento</h2><p className="mt-1 text-sm text-app-ink-muted">Próximos eventos aparecem primeiro. Um pagamento pendente ainda não libera a entrada.</p></div>
        {!groups.length ? <AppSurface className="space-y-2 p-6"><h3 className="font-semibold">Você ainda não tem ingressos</h3><p className="text-sm text-app-ink-muted">Após a confirmação da inscrição ou do pagamento, os ingressos ficam disponíveis aqui.</p><Link href="/ingressos" className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Encontrar um evento</Link></AppSurface> : groups.map(group => <section key={group.eventId} aria-labelledby={"wallet-event-" + group.eventId} className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-app-line pb-3"><div><h3 id={"wallet-event-" + group.eventId} className="break-words font-heading text-lg font-semibold">{group.tickets[0].title}</h3>{group.tickets[0].subtitle && <p className="mt-1 text-sm text-app-ink-muted">{group.tickets[0].subtitle}</p>}</div><Link href={"/ingressos/" + group.eventId} className="inline-flex min-h-11 items-center text-sm font-semibold text-app-brand-ink">Ver evento</Link></div>
          <div className="grid gap-3 sm:grid-cols-2">{group.tickets.map(ticket => <WalletTicket key={ticket.id} ticket={ticket} wallet={wallet} />)}</div>
        </section>)}
      </section>
      {waiting.length > 0 && <WalletWaitlists rows={waiting} title="Listas de espera" />}
      <TicketOrderHistory rows={history} role="guest" canReconcile={wallet.canReconcile} />
      {wallet.transfers && <details className="rounded-xl border border-app-line bg-app-surface p-4"><summary className="min-h-11 cursor-pointer text-sm font-semibold">Recebeu uma transferência de ingresso?</summary><TicketTransfer /></details>}
    </>}
  </AppPage>;
}
