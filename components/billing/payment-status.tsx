"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock3, CircleAlert, CreditCard, RefreshCw, Sparkles } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatBrl } from "@/lib/billing-display";

type StatusData = {
  order: {
    id: string;
    planName: string;
    kind: "monthly" | "package";
    amountCents: number;
    currency: "BRL";
    paymentState: string;
    checkoutUrl?: string;
    eventId: string | null;
    intendedAction: string;
  };
  charge: {
    status: string;
    paidAt?: string | null;
    validUntil?: string | null;
    autoPublishedAt?: string | null;
  } | null;
  event: { id: string; eventName: string; image: string; published: boolean } | null;
  publication: { kind: "monthly" | "package"; status: string; validUntil?: string | null } | null;
};

export function PaymentStatus({ orderId }: { orderId: string }) {
  const [data, setData] = useState<StatusData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let timeout: number | undefined;
    async function load() {
      try {
        const response = await fetch(`/api/organizador/checkout/${orderId}`, { cache: "no-store" });
        const result = await response.json() as StatusData & { message?: string };
        if (!response.ok) throw new Error(result.message ?? "Não foi possível consultar o pagamento.");
        if (!active) return;
        setData(result);
        setError("");
        setLoading(false);
      } catch (cause) {
        if (!active) return;
        setError(cause instanceof Error ? cause.message : "Não foi possível consultar o pagamento.");
        setLoading(false);
      }
    }
    void load();
    const terminal = data?.order.paymentState === "approved" ||
      data?.order.paymentState === "rejected" ||
      data?.order.paymentState === "refunded" ||
      data?.order.paymentState === "disputed";
    if (!terminal && attempt < 60) {
      timeout = window.setTimeout(() => setAttempt((value) => value + 1), attempt < 10 ? 4000 : 10000);
    }
    return () => {
      active = false;
      if (timeout) window.clearTimeout(timeout);
    };
  }, [attempt, data?.order.paymentState, orderId]);

  if (loading) {
    return (
      <section className="rounded-[1.75rem] border border-app-line bg-app-surface p-6 text-center shadow-app-sm">
        <Clock3 className="mx-auto size-10 text-app-brand" />
        <h1 className="mt-4 font-heading text-2xl font-semibold">Estamos confirmando seu pagamento</h1>
        <p className="mt-2 text-sm text-app-ink-muted">O Mercado Pago pode levar alguns instantes para atualizar a cobrança.</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-[1.75rem] border border-app-line bg-app-surface p-6 shadow-app-sm">
        <CircleAlert className="size-9 text-app-danger" />
        <h1 className="mt-4 font-heading text-2xl font-semibold">Não foi possível consultar</h1>
        <p className="mt-2 text-sm text-app-ink-muted">{error}</p>
        <Button type="button" className="mt-5" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}>
          <RefreshCw /> Tentar novamente
        </Button>
      </section>
    );
  }

  if (!data) return null;
  const approved = data.order.paymentState === "approved";
  const rejected = data.order.paymentState === "rejected";
  const pending = !approved && !rejected && data.order.paymentState !== "refunded" && data.order.paymentState !== "disputed";

  if (approved) {
    return (
      <section className="overflow-hidden rounded-[1.75rem] border border-app-line bg-app-surface shadow-app-md">
        <div className="bg-app-success-soft px-6 py-8 text-center">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-app-success text-white shadow-app-md">
            <CheckCircle2 className="size-8" />
          </span>
          <p className="mt-4 text-xs font-semibold tracking-[0.16em] text-app-success-ink uppercase">Pagamento confirmado</p>
          <h1 className="mt-2 font-heading text-3xl font-semibold">Tudo pronto para celebrar!</h1>
        </div>
        <div className="space-y-5 p-6">
          <div className="rounded-[1.25rem] bg-app-surface-muted p-4">
            <p className="text-sm text-app-ink-muted">{data.order.kind === "monthly" ? "Assinatura mensal" : "Compra avulsa"}</p>
            <p className="mt-1 font-heading text-lg font-semibold">{data.order.planName}</p>
            <p className="mt-1 text-sm">{formatBrl(data.order.amountCents)}</p>
            {data.event && <p className="mt-2 text-sm text-app-ink-muted">Convite: {data.event.eventName}</p>}
          </div>
          {data.publication?.status === "active" || data.event?.published ? (
            <p className="flex items-center gap-2 text-sm font-medium text-app-success-ink"><Sparkles className="size-4" /> O direito de publicação está disponível.</p>
          ) : (
            <p className="text-sm text-app-ink-muted">O pagamento foi confirmado. Publicação disponível na próxima etapa.</p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            {data.order.eventId && <Link href={`/organizador/eventos/${data.order.eventId}`} className={buttonVariants({ className: "min-h-11" })}>Abrir convite</Link>}
            <Link href="/organizador/assinatura" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>Ver minha cobrança</Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-[1.75rem] border border-app-line bg-app-surface p-6 shadow-app-sm">
      <span className={`grid size-12 place-items-center rounded-full ${rejected ? "bg-app-danger-soft text-app-danger-ink" : "bg-app-warning-soft text-app-warning-ink"}`}>
        {rejected ? <CircleAlert className="size-6" /> : <CreditCard className="size-6" />}
      </span>
      <h1 className="mt-4 font-heading text-2xl font-semibold">{rejected ? "Pagamento não aprovado" : "Estamos confirmando seu pagamento"}</h1>
      <p className="mt-2 text-sm text-app-ink-muted">
        {rejected
          ? "O Mercado Pago recusou ou cancelou esta tentativa. Nenhum benefício foi liberado."
          : "A confirmação pode levar alguns instantes. Você não precisa realizar uma nova compra."}
      </p>
      {pending && data.order.checkoutUrl && (
        <a href={data.order.checkoutUrl} className={buttonVariants({ variant: "outline", className: "mt-5" })}>Retomar checkout</a>
      )}
      {data.order.eventId && <Link href={`/organizador/eventos/${data.order.eventId}`} className={buttonVariants({ variant: "ghost", className: "mt-3" })}>Voltar ao convite</Link>}
    </section>
  );
}
