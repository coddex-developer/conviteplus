"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SupportNotices, useSupportNotices } from "@/components/support/support-notices";

export function OrganizerRequestBell() {
  const [pending, setPending] = useState<number | null>(null);
  const [unread, setUnread] = useState(0);
  const [billingUnread, setBillingUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const support = useSupportNotices("organizer");
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/organizador/notificacoes", { cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const result = await response.json() as { pending: number; unread: number; billingUnread?: number };
        setPending(result.pending);
        setUnread(result.unread ?? 0);
        setBillingUnread(result.billingUnread ?? 0);
      } catch {
        // A próxima atualização tentará novamente.
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    window.addEventListener("conviteplus:billing-changed", refresh);
    window.addEventListener("conviteplus:rsvp-notices-read", refresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", refresh); window.removeEventListener("conviteplus:billing-changed", refresh); window.removeEventListener("conviteplus:rsvp-notices-read", refresh); };
  }, []);
  const total = (pending ?? 0) + unread + billingUnread + support.count;
  return <>
    <Button type="button" size="icon" variant="outline" className="relative shrink-0"
      aria-label={`Notificações${total ? `, ${total} pendentes` : ""}`}
      onClick={() => { support.refresh(); setOpen(true); }}>
      <Bell aria-hidden="true" className="size-5" />
      {total > 0 && <span className="absolute -top-1 -right-1 rounded-full bg-app-brand px-1.5 text-xs leading-5 font-bold text-app-brand-fg">{total > 99 ? "99+" : total}</span>}
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader><DialogTitle>Notificações</DialogTitle><DialogDescription>Acompanhe confirmações, assinatura, pedidos e respostas do suporte.</DialogDescription></DialogHeader>
        <Link href="/organizador/notificacoes" onClick={() => setOpen(false)} className="block rounded-app-xl border border-app-line p-3.5 hover:bg-app-surface-muted">
          <span className="block font-semibold">Respostas e pedidos de participação</span>
          <span className="text-sm text-app-ink-muted">{pending === null ? "Ver pedidos" : `${pending} pedido(s) pendente(s) · ${unread} nova(s) resposta(s)`}</span>
        </Link>
        <Link href="/organizador/notificacoes#assinatura" onClick={() => setOpen(false)} className="block rounded-app-xl border border-app-line p-3.5 hover:bg-app-surface-muted"><span className="block font-semibold">Assinatura e pagamentos</span><span className="text-sm text-app-ink-muted">{billingUnread ? billingUnread + " novo(s) aviso(s)" : "Ver confirmações da assinatura"}</span></Link>
        {support.notices.length > 0 && <SupportNotices role="organizer" notices={support.notices} onOpen={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  </>;
}
