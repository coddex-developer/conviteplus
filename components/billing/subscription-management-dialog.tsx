"use client";

import { ControlButton } from "@/components/ui/controls";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatBrl } from "@/lib/billing-display";
import { useOrganizerFinancialRequest } from "@/components/organizer/use-financial-mfa";

export function SubscriptionManagementDialog({
  planName,
  coverageUntil,
  cancelOnly = false,
}: {
  planName: string;
  coverageUntil: Date;
  cancelOnly?: boolean;
}) {
  const router = useRouter();
  const mfa = useOrganizerFinancialRequest();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState("");
  const [plans, setPlans] = useState<Array<{ id: string; name: string; priceCents: number; maxActiveEvents: number | null; peoplePerEvent: number }>>([]);

  useEffect(() => {
    if (!open || cancelOnly) return;
    let active = true;
    fetch("/api/organizador/checkout", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json() as { offers?: Array<{ id: string; name: string; purchaseKind: string; priceCents: number; maxActiveEvents: number | null; peoplePerEvent: number }> };
        if (!response.ok) return;
        if (!active) return;
        setPlans((result.offers ?? []).filter((offer) => offer.purchaseKind === "monthly").map((offer) => ({
          id: offer.id,
          name: offer.name,
          priceCents: offer.priceCents,
          maxActiveEvents: offer.maxActiveEvents,
          peoplePerEvent: offer.peoplePerEvent,
        })));
      })
      .catch(() => {});
    return () => { active = false; };
  }, [open, cancelOnly]);

  async function cancelSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const body = JSON.stringify({ action: "cancel", reason: reason.trim(), nonce: crypto.randomUUID() });
      const response = await mfa.request(() => fetch("/api/organizador/assinatura", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
      }));
      if (!response) return;
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível cancelar a renovação.");
      toast.success("Cancelamento solicitado", {
        description: "Sua cobertura continua ativa até o vencimento já pago.",
      });
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível cancelar a renovação.");
    } finally {
      setPending(false);
    }
  }

  async function schedulePlanChange(planId: string) {
    if (!reason.trim()) {
      toast.error("Informe o motivo da alteração.");
      return;
    }
    setPending(true);
    try {
      const body = JSON.stringify({ action: "change_plan", planId, reason: reason.trim(), nonce: crypto.randomUUID() });
      const response = await mfa.request(() => fetch("/api/organizador/assinatura", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body,
      }));
      if (!response) return;
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível agendar a alteração.");
      toast.success("Alteração agendada", { description: "A mudança entrará em vigor no próximo ciclo já pago." });
      setOpen(false);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível agendar a alteração.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!pending) setOpen(next); }}>
      <DialogTrigger render={<Button type="button" variant={cancelOnly ? "destructive" : "outline"} className="min-h-11" />}>{cancelOnly ? "Cancelar mensalidade" : "Gerenciar assinatura"}</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[1.75rem] sm:max-w-lg">
        <span className="grid size-12 place-items-center rounded-full bg-app-warning-soft text-app-warning-ink">
          <CalendarX className="size-6" />
        </span>
        <DialogTitle>Cancelar renovação automática</DialogTitle>
        <DialogDescription>
          Você está no plano <strong>{planName}</strong>. Ao confirmar, a cobrança recorrente será encerrada.
          A cobertura já paga continuará ativa até {coverageUntil.toLocaleDateString("pt-BR")}.
        </DialogDescription>
        <div className="rounded-[1.25rem] border border-app-warning/25 bg-app-warning-soft p-4 text-sm text-app-warning-ink">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>Eventos mensais já publicados serão preservados durante a cobertura paga. Novas publicações poderão ser bloqueadas após o vencimento.</p>
          </div>
        </div>
        {!cancelOnly && plans.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">Alterar plano no próximo ciclo</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {plans.map((plan) => (
                <ControlButton
                  type="button"
                  key={plan.id}
                  disabled={pending || plan.name === planName}
                  onClick={() => void schedulePlanChange(plan.id)}
                  className="rounded-[1.25rem] border border-app-line bg-app-surface p-4 text-left transition hover:border-app-brand/40 disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <span className="block font-heading font-semibold">{plan.name}</span>
                  <span className="mt-1 block text-sm text-app-ink-muted">{formatBrl(plan.priceCents)} por mês</span>
                  <span className="mt-1 block text-xs text-app-ink-muted">{plan.maxActiveEvents === null ? "Eventos ilimitados" : `${plan.maxActiveEvents} eventos`} · até {plan.peoplePerEvent} pessoas</span>
                </ControlButton>
              ))}
            </div>
          </div>
        )}
        <form onSubmit={cancelSubscription} className="space-y-4">
          <Field htmlFor="subscription-cancel-reason" label="Motivo do cancelamento" required>
            <Textarea
              id="subscription-cancel-reason"
              required
              minLength={3}
              maxLength={300}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>Manter assinatura</DialogClose>
            <Button type="submit" variant="destructive" disabled={pending || reason.trim().length < 3}>
              {pending ? "Solicitando…" : "Confirmar cancelamento"}
            </Button>
          </div>
        </form>
        {mfa.dialog}
      </DialogContent>
    </Dialog>
  );
}
