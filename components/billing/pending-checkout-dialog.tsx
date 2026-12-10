"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock3, CreditCard, RefreshCw, ShieldCheck, TriangleAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatBrl } from "@/lib/billing-display";
import { useDeadlinePassed } from "@/components/billing/use-deadline-passed";
import { useOrganizerFinancialRequest } from "@/components/organizer/use-financial-mfa";

export type PendingCheckout = {
  id: string;
  planName: string;
  kind: "monthly" | "package";
  amountCents: number;
  paymentState: string;
  createdAt: string;
  expiresAt: string | null;
  expired: boolean;
  resumeUrl: string | null;
  eventId: string | null;
  reviewMessage?: string | null;
};

export function PendingCheckoutDialog({ order, onClose, onCanceled, onRetry }: {
  order: PendingCheckout | null;
  onClose: () => void;
  onCanceled: () => void;
  onRetry: () => Promise<string | void>;
}) {
  const router = useRouter();
  const mfa = useOrganizerFinancialRequest();
  const [canceling, setCanceling] = useState(false);
  const [checking,setChecking]=useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const localDeadlinePassed = useDeadlinePassed(order?.expiresAt);
  const expired = order?.expired || localDeadlinePassed === true;
  const review=!!order&&(expired||!!order.reviewMessage||["processing","reconciliation_required"].includes(order.paymentState));
  const canResume=!!order?.resumeUrl&&!review&&localDeadlinePassed!==null;
  const canCancel=!!order&&!review&&["checkout_created","awaiting_payment","rejected"].includes(order.paymentState);
  const busy=canceling||checking;
  function close() {
    if (busy) return;
    setConfirm(false);
    setError("");
    onClose();
  }

  async function cancel() {
    if (!order || busy || !canCancel) return;
    setCanceling(true);
    setError("");
    try {
      const response = await mfa.request(() => fetch(`/api/organizador/checkout/${encodeURIComponent(order.id)}/cancelar`, {
        method: "POST", cache: "no-store",
      }));
      if (!response) return;
      const result = await response.json() as { canceled?: boolean; message?: string };
      if (!response.ok || !result.canceled) throw new Error(result.message ?? "Não foi possível cancelar a compra.");
      toast.success("Tentativa encerrada", { description: "A conferência foi concluída. Você já pode iniciar uma nova compra." });
      setConfirm(false);
      onCanceled();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível cancelar a compra.");
    } finally {
      setCanceling(false);
    }
  }

  async function retry(){
    if(busy)return;
    setChecking(true);setConfirm(false);setError("");
    try{const message=await onRetry();if(message)setError(message);}catch(cause){setError(cause instanceof Error?cause.message:"Não foi possível verificar a compra.");}
    finally{setChecking(false);}
  }
  function track(){if(order)router.push("/organizador/checkout/"+encodeURIComponent(order.id));}
  return (
    <Dialog open={!!order} onOpenChange={next=>{if(!next)close();}}>
      {order&&<DialogContent showCloseButton={!busy} className="studio-pending-checkout-dialog cp-checkout-notice">
        <div className="cp-checkout-notice__banner">
          <div className="cp-checkout-notice__art" aria-hidden="true">
            <svg viewBox="0 0 240 112" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="190" cy="30" r="68" stroke="currentColor" strokeWidth="1" opacity=".17"/>
              <circle cx="190" cy="30" r="48" stroke="currentColor" strokeWidth="1" opacity=".2"/>
              <rect x="118" y="25" width="100" height="65" rx="13" transform="rotate(-12 118 25)" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity=".06"/>
              <path d="m121 40 95-20M132 68l28-6M134 76l15-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".45"/>
              <circle cx="184" cy="79" r="24" fill="var(--app-surface)" stroke="currentColor" strokeWidth="1.6"/>
              <path d="M184 65v15l9 5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M106 17v12m-6-6h12M228 80v12m-6-6h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".6"/>
            </svg>
          </div>
          <span className="relative grid size-12 place-items-center rounded-full border border-app-line bg-app-surface text-app-warning-ink">{review?<ShieldCheck className="size-6" aria-hidden="true"/>:<Clock3 className="size-6" aria-hidden="true"/>}</span>
          <span className="relative mt-3 block text-xs font-semibold tracking-wide text-app-warning-ink">{review?"CONFERÊNCIA DE PAGAMENTO":"COMPRA NÃO CONCLUÍDA"}</span>
        </div>
        <div className="grid gap-2">
          <DialogTitle>{confirm&&canCancel?"Encerrar esta tentativa?":review?"Precisamos conferir a compra anterior":"Você tem uma compra em andamento"}</DialogTitle>
          <DialogDescription>{confirm&&canCancel?"Se não houver pagamento em andamento, o link anterior será desativado. O pedido permanecerá no histórico.":review?"Tentamos encerrar a compra anterior automaticamente. Só precisamos da sua atenção quando existe uma cobrança em andamento ou não conseguimos confirmar o encerramento de um link já emitido.":"Para evitar uma cobrança duplicada, conclua a compra anterior ou encerre essa tentativa antes de iniciar outra."}</DialogDescription>
        </div>
        <div className="grid gap-2 rounded-app-xl border border-app-line bg-app-surface-muted p-3">
          <div className="flex flex-wrap items-center gap-2">
            <CreditCard className="size-5 shrink-0 text-app-ink-muted" aria-hidden="true"/>
            <div className="min-w-0 flex-1"><p className="break-words font-semibold">{order.planName}</p><p className="text-xs text-app-ink-muted">{order.kind==="monthly"?"Assinatura mensal":"Compra de créditos"}</p></div>
            <strong className="shrink-0">{formatBrl(order.amountCents)}{order.kind==="monthly"?"/mês":""}</strong>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-app-line pt-2 text-xs text-app-ink-muted">
            <span>{new Date(order.createdAt).toLocaleString("pt-BR")}</span><span className="font-semibold text-app-warning-ink">{review?"Em conferência":"Aguardando conclusão"}</span>
          </div>
          {order.eventId&&<p className="text-xs text-app-ink-muted">Vinculada a um convite anterior.</p>}
        </div>
        {review&&order.reviewMessage&&<p role="status" className="flex items-start gap-2 text-xs text-app-ink-muted"><TriangleAlert className="size-4 shrink-0" aria-hidden="true"/>{order.reviewMessage}</p>}
        {error&&<p role="alert" className="rounded-app-lg bg-app-danger-soft p-3 text-sm text-app-danger-ink">{error}</p>}
        {confirm&&canCancel?<div className="grid gap-2">
          <Button type="button" variant="destructive" disabled={busy} onClick={()=>void cancel()}>{canceling?"Conferindo encerramento…":"Confirmar encerramento"}</Button>
          <Button type="button" variant="outline" disabled={busy} onClick={()=>{setConfirm(false);setError("");}}>Manter compra anterior</Button>
        </div>:<div className="grid gap-3">
          {canResume?<div className="grid gap-1.5"><Button type="button" disabled={busy} onClick={()=>window.location.assign(order.resumeUrl!)}>Continuar pagamento anterior <ArrowRight aria-hidden="true"/></Button><p className="text-xs text-app-ink-muted">Retoma a compra do plano acima, sem criar outro pedido.</p></div>:<div className="grid gap-1.5"><Button type="button" disabled={busy} onClick={()=>void retry()}><RefreshCw aria-hidden="true"/>{checking?"Abrindo compra…":"Tentar nova compra"}</Button><p className="text-xs text-app-ink-muted">Tenta encerrar a tentativa sem pagamento e abre a compra que você escolheu.</p></div>}
          {canCancel&&<div className="grid gap-1.5 border-t border-app-line pt-3"><Button type="button" variant="outline" disabled={busy} onClick={()=>setConfirm(true)}><XCircle aria-hidden="true"/>Encerrar tentativa anterior</Button><p className="text-xs text-app-ink-muted">Escolha esta opção se quiser comprar outro plano ou pacote.</p></div>}
          <Button type="button" variant="ghost" disabled={busy} onClick={track}>Ver situação da compra</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={close}>Agora não</Button>
        </div>}
        {mfa.dialog}
      </DialogContent>}
    </Dialog>
  );
}
