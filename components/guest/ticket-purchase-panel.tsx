"use client";
import { ControlButton } from "@/components/ui/controls";
import { AppSurface } from "@/components/ui/app-surfaces";
import { RichTextRenderer } from "@/components/ui/rich-text/rich-text-renderer";
import { useState } from "react";
import Link from "next/link";
import TicketCheckout from "./ticket-checkout";
import type { TicketMarketplaceMode } from "@/lib/ticketing/marketplace-mode";
import { ticketCatalogReturnTo } from "@/features/guest/ui/guest-presentation";

type Choice = { id: string; name: string; description?: string; descriptionRich?: unknown; priceCents: number; available: number; maxQuantity: number; entryClosesAt: string | null };
const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value / 100);
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default function TicketPurchasePanel({ eventId, lots, authenticated, coupons, open, mode = "test", initialLot, initialQuantity, multi = false, remaining = 10, buyerLimit = 10, initialCart, preview = false, catalogReturnTo }: {
  eventId: string; lots: Choice[]; authenticated: boolean; coupons: boolean; open: boolean; mode?: TicketMarketplaceMode; initialLot?: string; initialQuantity?: number; multi?: boolean; remaining?: number; buyerLimit?: number; initialCart?: string; preview?: boolean; catalogReturnTo?: string;
}) {
  const limit = Math.min(10, remaining);
  const [selection, setSelection] = useState<Record<string, number>>(() => {
    const result: Record<string, number> = {};
    const entries = multi && initialCart && initialCart.length <= 300 ? initialCart.split(",").map(value => value.split(":")) : [[initialLot ?? "", String(initialQuantity ?? 1)]];
    let left = limit, free = 0;
    for (const [id, raw] of entries) {
      const lot = lots.find(row => row.id === id);
      if (!lot || !/^\d{1,2}$/.test(raw ?? "") || result[id] || !multi && Object.keys(result).length) continue;
      const quantity = Math.min(Number(raw), lot.maxQuantity, left, lot.priceCents === 0 ? 1 - free : 10);
      if (quantity > 0) { result[id] = quantity; left -= quantity; if (lot.priceCents === 0) free += quantity; }
    }
    return result;
  });
  const [busy, setBusy] = useState(false);
  const lines = lots.filter(lot => selection[lot.id] > 0 && lot.maxQuantity > 0).map(lot => ({ lotId: lot.id, name: lot.name, quantity: Math.min(selection[lot.id], lot.maxQuantity), priceCents: lot.priceCents }));
  const quantity = lines.reduce((sum, line) => sum + line.quantity, 0), free = lines.reduce((sum, line) => sum + (line.priceCents === 0 ? line.quantity : 0), 0), total = lines.reduce((sum, line) => sum + line.quantity * line.priceCents, 0);
  function change(lot: Choice, delta: number) {
    setSelection(previous => {
      const next = multi ? { ...previous } : previous[lot.id] ? { [lot.id]: previous[lot.id] } : {};
      const count = Object.values(next).reduce((sum, value) => sum + value, 0);
      const freebies = lots.reduce((sum, row) => sum + (row.priceCents === 0 ? next[row.id] ?? 0 : 0), 0);
      if (delta > 0 && (count >= limit || lot.priceCents === 0 && freebies >= 1)) return previous;
      const selected = Math.max(0, Math.min(lot.maxQuantity, (next[lot.id] ?? 0) + delta));
      if (selected) next[lot.id] = selected; else delete next[lot.id];
      return next;
    });
  }
  const cart = lines.map(line => line.lotId + ":" + line.quantity).join(",");
  const selectionParams = new URLSearchParams();
  if (multi && cart) selectionParams.set("cart", cart);
  else if (lines[0]) { selectionParams.set("lot", lines[0].lotId); selectionParams.set("quantity", String(lines[0].quantity)); }
  const catalog = ticketCatalogReturnTo(catalogReturnTo);
  if (catalog !== "/ingressos") selectionParams.set("returnTo", catalog);
  const returnTo = "/ingressos/" + eventId + (selectionParams.size ? "?" + selectionParams.toString() : "");
  const checkoutKey = lines.map(line => `${line.lotId}:${line.quantity}:${line.priceCents}`).join(",");
  return <AppSurface className="space-y-5 p-4 sm:p-5" id="comprar-ingressos" aria-labelledby="purchase-title">
    <div><h2 id="purchase-title" className="font-heading text-xl font-semibold">Escolha seus ingressos</h2><p className="mt-1 text-sm text-app-ink-muted">Selecione, confira o resumo e confirme a inscrição.</p></div>
    {!open ? <p className="rounded-xl bg-app-surface-muted p-4 text-sm">As inscrições deste evento estão encerradas.</p> : !lots.length ? <p className="rounded-xl bg-app-surface-muted p-4 text-sm">Não há ingressos disponíveis agora. Consulte as informações do evento.</p> : <>
      <div className="divide-y divide-app-line">{lots.map(lot => {
        const selected = lines.find(line => line.lotId === lot.id)?.quantity ?? 0;
        return <article key={lot.id} className="space-y-3 py-4 first:pt-0">
          <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{lot.name}</h3><p className="mt-1 font-semibold">{lot.priceCents ? money(lot.priceCents) : "Gratuito"}</p><p className="mt-1 text-xs text-app-ink-muted">{lot.available > 0 ? lot.available + " vagas disponíveis" : "Esgotado"}</p></div>
            <div className="flex shrink-0 items-center gap-1"><ControlButton type="button" aria-label={"Remover " + lot.name} disabled={preview || busy || !selected} onClick={() => change(lot, -1)} className="size-11 rounded-xl border border-app-line disabled:opacity-40">−</ControlButton><span aria-live="polite" aria-label={`${selected} ingresso(s) de ${lot.name}`} className="w-8 text-center font-semibold tabular-nums">{selected}</span><ControlButton type="button" aria-label={"Adicionar " + lot.name} disabled={preview || busy || selected >= lot.maxQuantity || multi && quantity >= limit || multi && lot.priceCents === 0 && free >= 1} onClick={() => change(lot, 1)} className="size-11 rounded-xl border border-app-line disabled:opacity-40">+</ControlButton></div>
          </div>
          {Boolean(lot.description || lot.descriptionRich) && <details className="text-sm"><summary className="cursor-pointer font-medium text-app-brand-ink">Informações deste lote</summary><RichTextRenderer value={lot.descriptionRich} fallback={lot.description ?? ""} className="mt-2 text-sm" /></details>}
          {lot.entryClosesAt && <p className="text-xs text-app-ink-muted">Entrada até {date.format(new Date(lot.entryClosesAt))}</p>}
        </article>;
      })}</div>
      {lots.some(lot => lot.priceCents > 0) && <div className="space-y-2 text-xs leading-5 text-app-ink-muted"><p>O valor exibido inclui a comissão da plataforma. Eventuais custos de parcelamento são apresentados pelo Mercado Pago antes do pagamento.</p><p>{multi ? `Até ${buyerLimit} ingresso(s) por comprador, incluindo uma cortesia.` : "Um tipo de ingresso por pedido."} Consulte as regras de cancelamento e reembolso do evento.</p></div>}
      <div id="purchase-summary" className="scroll-mt-24 border-t border-app-line pt-4">
        {preview ? <p className="text-sm">Prévia: inscrições e pagamentos desativados.</p> : quantity > 0 ? authenticated ? <TicketCheckout key={checkoutKey} eventId={eventId} lines={lines} multiple={multi} coupons={coupons} mode={mode} returnTo={returnTo} onBusyChange={setBusy} /> : <div className="space-y-3"><p className="flex justify-between gap-3 font-semibold"><span>Total · {quantity} ingresso(s)</span><span>{total ? money(total) : "Gratuito"}</span></p><p className="text-sm text-app-ink-muted">Entre com seu e-mail para conferir e concluir esta seleção.</p><Link className="flex min-h-12 items-center justify-center rounded-xl bg-app-brand px-4 text-center text-sm font-semibold text-app-brand-fg" href={"/convidado/entrar?next=" + encodeURIComponent(returnTo)}>Entrar para continuar</Link></div> : <p className="rounded-xl bg-app-surface-muted p-4 text-center text-sm text-app-ink-muted">Selecione ao menos um ingresso para continuar.</p>}
      </div>
    </>}
    {!preview && !busy && open && lots.some(lot => lot.maxQuantity > 0) && <a href={quantity > 0 ? "#purchase-summary" : "#comprar-ingressos"} className="fixed inset-x-4 bottom-4 z-10 rounded-xl bg-app-brand p-3 text-center text-sm font-semibold text-app-brand-fg shadow-app-md lg:hidden">{quantity > 0 ? "Conferir seleção · " + (total ? money(total) : "Gratuito") : "Selecionar ingressos"}</a>}
  </AppSurface>;
}
