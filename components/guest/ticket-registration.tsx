"use client";
import { useState } from "react";
import { ControlSelect } from "@/components/ui/controls";
import TicketCheckout from "./ticket-checkout";
import type { TicketMarketplaceMode } from "@/lib/ticketing/marketplace-mode";

/** Compatibility entry point; single-lot and mixed selections share the same confirmation flow. */
export default function TicketRegistration({ eventId, lotId, paid = false, priceCents = 0, maxQuantity = 1, coupons = false, mode = "test", selectedQuantity, onBusyChange }: { eventId: string; lotId: string; paid?: boolean; priceCents?: number; maxQuantity?: number; coupons?: boolean; mode?: TicketMarketplaceMode; selectedQuantity?: number; onBusyChange?: (busy: boolean) => void }) {
  const [quantity, setQuantity] = useState(selectedQuantity ?? 1), [busy, setBusy] = useState(false);
  const count = selectedQuantity ?? quantity;
  return <div className="space-y-4">
    {paid && maxQuantity > 1 && selectedQuantity === undefined && <label className="block space-y-1.5 text-sm font-medium"><span>Quantidade</span><ControlSelect value={count} disabled={busy} onChange={event => setQuantity(Number(event.target.value))} className="min-h-11 w-full rounded-xl border border-app-line px-3">{Array.from({ length: Math.min(10, maxQuantity) }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</ControlSelect></label>}
    <TicketCheckout key={`${lotId}:${count}:${priceCents}`} eventId={eventId} lines={[{ lotId, name: "Ingresso", quantity: count, priceCents: paid ? priceCents : 0 }]} multiple={false} coupons={coupons} mode={mode} returnTo={`/ingressos/${eventId}?lot=${lotId}&quantity=${count}`} onBusyChange={value => { setBusy(value); onBusyChange?.(value); }} />
  </div>;
}
