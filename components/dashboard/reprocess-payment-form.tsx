"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function ReprocessPaymentForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const paymentId = String(data.get("paymentId") ?? "").trim();
    setPending(true);
    try {
      const response = await fetch("/api/admin/pagamentos/reprocessar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: String(data.get("orderId")).trim(), ...(paymentId && { paymentId }) }),
      });
      const result = await response.json() as { message?: string; checked?: boolean; paymentState?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível consultar.");
      toast.success(result.checked ? `Consulta concluída. Estado do pedido: ${result.paymentState}` : `Sem alteração. Estado do pedido: ${result.paymentState}`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível consultar.");
    } finally {
      setPending(false);
    }
  }
  return <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
    <Field label="ID do pedido" htmlFor="reprocess-order" required><Input id="reprocess-order" name="orderId" required pattern="[a-fA-F0-9]{24}" /></Field>
    <Field label="ID do pagamento no provedor (opcional)" htmlFor="reprocess-payment"><Input id="reprocess-payment" name="paymentId" maxLength={100} /></Field>
    <div><Button type="submit" disabled={pending}>{pending ? "Consultando…" : "Consultar no Mercado Pago"}</Button></div>
  </form>;
}
