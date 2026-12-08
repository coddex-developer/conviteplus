"use client";

import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock3, CircleAlert, CreditCard, RefreshCw, Sparkles } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatBrl } from "@/lib/billing-display";
import { useDeadlinePassed } from "@/components/billing/use-deadline-passed";

type StatusData = {
  order: {
    id: string;
    planName: string;
    kind: "monthly" | "package";
    amountCents: number;
    currency: "BRL";
    paymentState: string;
    checkoutUrl?: string | null;
    checkoutExpiresAt?: string | null;
    eventId: string | null;
    intendedAction: string;
  };
  charge: {
    status: string;
    paidAt?: string | null;
    validUntil?: string | null;
    autoPublishedAt?: string | null;
    packageCreditGrant?: number;
  } | null;
  event: { id: string; eventName: string; image: string; published: boolean; localCoverPending?: boolean } | null;
  publication: { kind: "monthly" | "package"; status: string; validUntil?: string | null } | null;
};

const finalStates = new Set(["approved", "partially_refunded", "rejected", "canceled", "refunded", "disputed"]);

export function PaymentStatus({ orderId, paymentId }: { orderId: string; paymentId?: string }) {
  const router = useRouter();
  const [data, setData] = useState<StatusData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [verification, setVerification] = useState(0);
  const refreshed = useRef(false);
  const localDeadlinePassed = useDeadlinePassed(data?.order.checkoutExpiresAt);
  const approved = data?.order.paymentState === "approved" || data?.order.paymentState === "partially_refunded";

  useEffect(() => {
    const controller = new AbortController();
    let timeout: number | undefined;
    let attempts = 0;
    const query = paymentId ? `?payment_id=${encodeURIComponent(paymentId)}` : "";
    async function load() {
      try {
        const response = await fetch(`/api/organizador/checkout/${orderId}${query}`, {
          method: "POST", cache: "no-store", signal: controller.signal,
        });
        const result = await response.json() as StatusData & { message?: string };
        if (!response.ok) throw new Error(result.message ?? "Não foi possível consultar o pagamento.");
        if (controller.signal.aborted) return;
        setData(result);
        setError("");
        setLoading(false);
        if (finalStates.has(result.order.paymentState)) return;
      } catch (cause) {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : "Não foi possível consultar o pagamento.");
        setLoading(false);
      }
      if (++attempts < 60) timeout = window.setTimeout(load, attempts < 6 ? 5_000 : 12_000);
    }
    void load();
    return () => {
      controller.abort();
      if (timeout) window.clearTimeout(timeout);
    };
  }, [orderId, paymentId, verification]);

  useEffect(() => {
    if (approved && !refreshed.current) {
      refreshed.current = true;
      window.dispatchEvent(new Event("conviteplus:billing-check"));
      router.refresh();
    }
  }, [approved, router]);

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
        <Button type="button" className="mt-5" onClick={() => { setLoading(true); setVerification((value) => value + 1); }}>
          <RefreshCw /> Tentar novamente
        </Button>
      </section>
    );
  }

  if (!data) return null;
  const rejected = ["rejected", "canceled", "refunded", "disputed"].includes(data.order.paymentState);
  const expired = data.order.paymentState === "expired" || (!rejected && !data.charge && localDeadlinePassed === true);
  const expiredMessage = expired ? "Este checkout expirou localmente, mas se o pagamento foi feito ele ainda será reconhecido após a conferência. Caso contrário, volte às ofertas para cancelar a tentativa anterior e iniciar uma nova cobrança." : null;
  const grantedCredits = data.charge?.packageCreditGrant ?? 0;

  if (approved) {
    return (
      <section className="overflow-hidden rounded-[1.75rem] border border-app-line bg-app-surface shadow-app-md">
        <div className="bg-app-success-soft px-6 py-8 text-center">
          <span className="mx-auto grid size-16 place-items-center rounded-full bg-app-success text-app-canvas shadow-app-md">
            <CheckCircle2 className="size-8" />
          </span>
          <p className="mt-4 text-xs font-semibold tracking-[0.16em] text-app-success-ink uppercase">Pagamento confirmado</p>
          <h1 className="mt-2 font-heading text-3xl font-semibold">{data.order.kind === "monthly" ? "Excelente escolha!" : "Tudo pronto para celebrar!"}</h1>
        </div>
        <div className="space-y-5 p-6">
          <div className="rounded-[1.25rem] bg-app-surface-muted p-4">
            <p className="text-sm text-app-ink-muted">{data.order.kind === "monthly" ? "Assinatura mensal" : "Compra avulsa"}</p>
            <p className="mt-1 font-heading text-lg font-semibold">{data.order.planName}</p>
            <p className="mt-1 text-sm">{formatBrl(data.order.amountCents)}</p>
            {data.event && <p className="mt-2 text-sm text-app-ink-muted">Convite: {data.event.eventName}</p>}
          </div>
          {data.order.kind === "package" && grantedCredits > 0 && (
            <p className="text-sm font-semibold text-app-success-ink">
              <CreditOdometer value={grantedCredits} /> {grantedCredits === 1 ? "crédito de publicação liberado" : "créditos de publicação liberados"}
            </p>
          )}
          {data.publication?.status === "active" || data.event?.published ? (
            <p className="flex items-center gap-2 text-sm font-medium text-app-success-ink"><Sparkles className="size-4" /> O direito de publicação está disponível.</p>
          ) : data.order.kind === "monthly" && <p className="text-sm font-semibold text-app-success-ink">Seu pagamento foi confirmado. Aproveite os benefícios do seu plano e confira a validade na sua assinatura.</p>}
          {data.event?.localCoverPending && !data.event.published && <p className="text-sm text-app-ink-muted">Pagamento confirmado. Abra o convite neste mesmo navegador e clique em Publicar para enviar a foto e concluir a publicação.</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            {data.order.eventId && <Link href={`/organizador/eventos/${data.order.eventId}`} className={buttonVariants({ className: "min-h-11" })}>{data.event?.localCoverPending && !data.event.published ? "Concluir publicação" : "Abrir convite"}</Link>}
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
      <h1 className="mt-4 font-heading text-2xl font-semibold">{rejected ? "Pagamento indisponível" : expired ? "Prazo do pedido encerrado" : "Estamos confirmando seu pagamento"}</h1>
      <p className="mt-2 text-sm text-app-ink-muted">
        {rejected
          ? "Consulte os detalhes desta cobrança na sua conta do Mercado Pago."
          : expiredMessage ?? "A confirmação pode levar alguns instantes. Você pode fechar esta página: o pagamento continua sendo conferido em segundo plano e aparece no histórico. Voltar do checkout não confirma o pagamento."}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => { setLoading(true); setVerification((value) => value + 1); }}>
          <RefreshCw /> Conferir pagamento
        </Button>
        {!rejected && !expired && localDeadlinePassed !== null && !paymentId && data.order.checkoutUrl && (
          <a href={data.order.checkoutUrl} className={buttonVariants({ variant: "ghost" })}>Retomar checkout</a>
        )}
        <Link href="/organizador/assinatura/pagamentos" className={buttonVariants({ variant: "ghost" })}>Ver minhas compras</Link>
      </div>
      {data.order.eventId && <Link href={`/organizador/eventos/${data.order.eventId}`} className={buttonVariants({ variant: "ghost", className: "mt-3" })}>Voltar ao convite</Link>}
    </section>
  );
}
