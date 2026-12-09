"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock3, CreditCard } from "lucide-react";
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
};

export function PendingCheckoutDialog({ order, onClose, onCanceled }: {
  order: PendingCheckout | null;
  onClose: () => void;
  onCanceled: () => void;
}) {
  const router = useRouter();
  const mfa = useOrganizerFinancialRequest();
  const [canceling, setCanceling] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const localDeadlinePassed = useDeadlinePassed(order?.expiresAt);
  const expired = order?.expired || localDeadlinePassed === true;
  const canCancel = !!order && ["checkout_created", "awaiting_payment", "reconciliation_required", "expired", "rejected"].includes(order.paymentState);
  function close() {
    if (canceling) return;
    setConfirm(false);
    setError("");
    onClose();
  }

  async function cancel() {
    if (!order || canceling) return;
    setCanceling(true);
    setError("");
    try {
      const response = await mfa.request(() => fetch(`/api/organizador/checkout/${encodeURIComponent(order.id)}/cancelar`, {
        method: "POST", cache: "no-store",
      }));
      if (!response) return;
      const result = await response.json() as { canceled?: boolean; message?: string };
      if (!response.ok || !result.canceled) throw new Error(result.message ?? "Não foi possível cancelar a compra.");
      toast.success("Checkout cancelado", { description: "Agora você pode iniciar uma nova compra." });
      setConfirm(false);
      onCanceled();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível cancelar a compra.");
    } finally {
      setCanceling(false);
    }
  }

  return (
    <Dialog open={!!order} onOpenChange={next => { if (!next) close(); }}>
      {order && <DialogContent showCloseButton={!canceling} className="studio-pending-checkout-dialog">
        <span className="grid size-12 place-items-center rounded-full bg-app-warning-soft text-app-warning-ink"><Clock3 className="size-6" /></span>
        <DialogTitle>{expired ? "Seu checkout anterior expirou" : "Você tem uma compra em andamento"}</DialogTitle>
        <DialogDescription>
          {expired ? "Encerre a tentativa anterior para iniciar uma nova compra com segurança." :
            "Retome sua compra anterior ou cancele o checkout antes de iniciar outro."}
        </DialogDescription>
        <div className="space-y-3 rounded-app-xl border border-app-line bg-app-surface-muted p-4">
          <div className="flex items-center gap-3">
            <CreditCard className="size-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="break-words font-semibold">{order.planName}</p>
              <p className="text-xs text-app-ink-muted">{order.kind === "monthly" ? "Assinatura mensal" : "Compra avulsa de créditos"}</p>
            </div>
            <strong className="shrink-0">{formatBrl(order.amountCents)}{order.kind === "monthly" ? "/mês" : ""}</strong>
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-xs text-app-ink-muted">
            <span>Criado em {new Date(order.createdAt).toLocaleString("pt-BR")}</span>
            <span>{order.paymentState === "processing" ? "Em análise" : expired ? "Prazo encerrado" : "Aguardando conclusão"}</span>
          </div>
          {order.eventId && <p className="text-xs text-app-ink-muted">Esta compra está vinculada a um convite anterior.</p>}
        </div>
        {confirm && <p className="text-sm">Deseja cancelar esta tentativa? Se o pagamento já estiver em processamento, o cancelamento não será liberado.</p>}
        {error && <p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
        <div className="grid gap-2">
          {!confirm && order.resumeUrl && !expired && localDeadlinePassed !== null && <Button type="button" disabled={canceling} onClick={() => window.location.assign(order.resumeUrl!)}>Retomar pagamento</Button>}
          {!confirm && <Button type="button" variant="outline" disabled={canceling} onClick={() => router.push(`/organizador/checkout/${encodeURIComponent(order.id)}`)}>Acompanhar compra</Button>}
          {canCancel && <Button type="button" variant={confirm ? "destructive" : "outline"} disabled={canceling} onClick={() => confirm ? void cancel() : setConfirm(true)}>
            {canceling ? "Conferindo cancelamento…" : confirm ? "Confirmar cancelamento" : "Cancelar checkout"}
          </Button>}
          <Button type="button" variant="ghost" disabled={canceling} onClick={() => confirm ? (setConfirm(false), setError("")) : close()}>{confirm ? "Voltar" : "Fechar"}</Button>
        </div>
        {mfa.dialog}
      </DialogContent>}
    </Dialog>
  );
}
