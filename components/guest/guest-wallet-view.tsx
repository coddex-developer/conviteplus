import Link from "next/link";
import { RichTextHtmlRenderer } from "@/components/ui/rich-text/rich-text-html-renderer";
import { TicketInfoPrint } from "@/components/guest/ticket-info-print";
import TicketOrderHistory from "@/components/ticket-order-history";
import TicketWalletActions from "@/components/guest/ticket-wallet-actions";
import GoogleWalletCard from "@/components/guest/google-wallet-card";
import TicketPass from "@/components/guest/ticket-pass";
import TicketTransfer from "@/components/guest/ticket-transfer";
import type { GuestWallet } from "@/features/guest/domain/guest-wallet";

export function GuestWalletView({ wallet }: { wallet: GuestWallet }) {
  const { verified, transfers, tickets, waiting, googleWalletReady, appleWalletReady } = wallet;
  const history = wallet.history.map(row => ({ ...row, createdAt: row.createdAt ? new Date(row.createdAt) : undefined, expiresAt: row.expiresAt ? new Date(row.expiresAt) : undefined, lastVerifiedAt: row.lastVerifiedAt ? new Date(row.lastVerifiedAt) : null, releaseAt: row.releaseAt ? new Date(row.releaseAt) : null }));
  return <main className="mx-auto max-w-4xl space-y-5 p-4 sm:p-7">
    <Link href="/convidado" className="text-sm font-semibold text-app-brand-ink">Voltar ao início</Link>
    <h1 className="font-heading text-2xl font-bold">Meus ingressos</h1>
    <p className="text-sm text-app-ink-muted">Consulte seus ingressos e os respectivos estados. Nunca compartilhe seu código de entrada.</p>
    {verified && transfers && <TicketTransfer />}
    {!verified ? <p className="rounded-xl border border-app-line bg-app-surface p-4">Verifique o e-mail da sua conta para acessar seus ingressos.</p> : !tickets.length ? <p className="rounded-xl border border-app-line bg-app-surface p-4">Você ainda não possui ingressos.</p> : <section className="grid gap-3 sm:grid-cols-2">
      {tickets.map(ticket => <TicketPass key={ticket.id} appearance={ticket.appearance} title={ticket.title} subtitle={ticket.subtitle} status={ticket.status}>
        {ticket.paid && <p className="mb-3 text-xs font-medium">Ingresso {ticket.seatNumber}</p>}
        {ticket.usable ? <><TicketWalletActions eventId={ticket.eventId} ticketId={ticket.id} paid={ticket.paid} />{googleWalletReady && <GoogleWalletCard ticketId={ticket.id} />}{" "}{appleWalletReady && <div className="space-y-2 border-t border-app-line pt-3"><a href={"/api/guest/tickets/" + encodeURIComponent(ticket.id) + "/apple-wallet"} className="inline-flex min-h-11 items-center rounded-xl border border-app-line px-3 text-sm font-semibold">Adicionar cartão ao Apple Wallet</a><p className="text-xs text-app-ink-muted">Cartão informativo, sem código de entrada. Consulte a carteira autenticada para validar o ingresso.</p></div>}{transfers && <TicketTransfer ticketId={ticket.id} />}</> : <p className="text-sm text-app-ink-muted">Consulte o histórico de pedidos ou o organizador. Nenhum código de entrada disponível.</p>}
        {ticket.usable && ticket.showInformation ? <details className="mt-3 border-t border-app-line pt-3"><summary className="cursor-pointer text-sm font-semibold">Informações e regras do evento</summary><div className="mt-3 space-y-4">{ticket.lot && <RichTextHtmlRenderer value={ticket.lot.rich} fallback={ticket.lot.text} />}<RichTextHtmlRenderer value={ticket.description.rich} fallback={ticket.description.text} /><RichTextHtmlRenderer value={ticket.rules.rich} fallback={ticket.rules.text} /></div></details> : null}
        {ticket.usable && <TicketInfoPrint title={ticket.printTitle} subtitle={ticket.subtitle ?? ""} information={ticket.printInformation} />}
        {ticket.support && <a href={ticket.support} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-app-line px-3 text-sm font-semibold">Suporte do organizador via WhatsApp</a>}
      </TicketPass>)}
    </section>}
    {waiting.length > 0 && <section className="space-y-2 rounded-xl border p-4"><h2 className="font-semibold">Listas de espera</h2>{waiting.map(row => <div key={row.id}><Link href={"/ingressos/" + row.eventId} className="underline">Consultar evento</Link> · {row.status === "notified" ? "Vagas identificadas, sem reserva" : "Aguardando vagas"}</div>)}</section>}
    <TicketOrderHistory rows={history} role="guest" canReconcile={wallet.canReconcile} />
  </main>;
}
