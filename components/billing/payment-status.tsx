"use client";

import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock3, CircleAlert, CreditCard, RefreshCw, Sparkles, XCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatBrl } from "@/lib/billing-display";
import { useDeadlinePassed } from "@/components/billing/use-deadline-passed";
import { useOrganizerFinancialRequest } from "@/components/organizer/use-financial-mfa";
import { PremiumCrown } from "@/components/ui/premium-crown";
import { CreditCoins } from "@/components/ui/credit-coins";
import { ConfirmationEffect } from "@/components/confirmation-effect";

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

function PaymentArtwork({ unavailable = false }: { unavailable?: boolean }) {
  return <div className="relative mx-auto grid h-32 w-full max-w-[260px] place-items-center overflow-hidden" aria-hidden="true">
    <svg viewBox="0 0 260 132" fill="none" className="h-full w-full text-app-brand-ink">
      <ellipse cx="130" cy="119" rx="89" ry="8" fill="currentColor" opacity=".07"/>
      <circle cx="130" cy="62" r="58" fill="currentColor" opacity=".05"/>
      <circle cx="130" cy="62" r="49" stroke="currentColor" opacity=".18" strokeDasharray="3 6"/>
      <g transform="rotate(-12 111 65)">
        <rect x="53" y="28" width="117" height="73" rx="15" fill="var(--app-surface)" stroke="currentColor" strokeWidth="1.7"/>
        <path d="M53 48h117v13H53z" fill="currentColor" opacity=".12"/>
        <rect x="66" y="69" width="20" height="13" rx="3" fill="currentColor" opacity=".2"/>
        <path d="M66 90h35m7 0h13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" opacity=".5"/>
      </g>
      <circle cx="178" cy="80" r="28" fill="var(--app-surface)" stroke="currentColor" strokeWidth="1.7"/>
      {unavailable ? <path d="m169 71 18 18m0-18-18 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/> : <><circle cx="178" cy="80" r="17" stroke="currentColor" strokeWidth="2"/><path d="M178 69v12l8 4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></>}
      <path d="M34 34v12m-6-6h12m184-14v12m-6-6h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity=".5"/>
    </svg>
  </div>;
}

export function PaymentStatus({ orderId, paymentId, canManageCheckout = false }: { orderId: string; paymentId?: string; canManageCheckout?: boolean }) {
  const router = useRouter();
  const mfa = useOrganizerFinancialRequest();
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const cancellationLock = useRef(false);
  const [data, setData] = useState<StatusData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [verification, setVerification] = useState(0);
  const refreshed = useRef(false);
  const localDeadlinePassed = useDeadlinePassed(data?.order.checkoutExpiresAt);
  const approved = data?.order.paymentState === "approved" || data?.order.paymentState === "partially_refunded";

  useEffect(() => {
    if (canceling) return;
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
  }, [orderId, paymentId, verification, canceling]);

  useEffect(() => {
    if (approved && !refreshed.current) {
      refreshed.current = true;
      window.dispatchEvent(new Event("conviteplus:billing-check"));
      router.refresh();
    }
  }, [approved, router]);

  const canCancel = canManageCheckout && !!data && ["checkout_created", "awaiting_payment", "reconciliation_required", "expired", "rejected"].includes(data.order.paymentState) &&
    (!data.charge || ["rejected", "canceled", "cancelled"].includes(data.charge.status));

  async function cancelCheckout() {
    if (!canCancel || cancellationLock.current) return;
    cancellationLock.current = true;
    setCanceling(true);
    setCancelError("");
    try {
      const response = await mfa.request(() => fetch(`/api/organizador/checkout/${encodeURIComponent(orderId)}/cancelar`, { method: "POST", cache: "no-store" }));
      if (!response) return;
      const result = await response.json() as { canceled?: boolean; message?: string };
      if (!response.ok || !result.canceled) throw new Error(result.message ?? "Não foi possível cancelar o checkout.");
      setData(current => current ? { ...current, order: { ...current.order, paymentState: "canceled", checkoutUrl: null } } : current);
      setCancelConfirm(false);
      window.dispatchEvent(new Event("conviteplus:billing-check"));
      router.refresh();
    } catch (cause) {
      setCancelError(cause instanceof Error ? cause.message : "Não foi possível cancelar o checkout.");
    } finally {
      cancellationLock.current = false;
      setCanceling(false);
      setVerification(value => value + 1);
    }
  }

  if (loading) {
    return (
      <section className="rounded-[1.75rem] border border-app-line bg-app-surface p-6 text-center shadow-app-sm">
        <PaymentArtwork />
        <Clock3 className="mx-auto size-5 text-app-brand motion-safe:animate-pulse" />
        <h1 className="mt-4 font-heading text-2xl font-semibold">Estamos confirmando seu pagamento</h1>
        <p className="mt-2 text-sm text-app-ink-muted">O Mercado Pago pode levar alguns instantes para atualizar a cobrança.</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-[1.75rem] border border-app-line bg-app-surface p-6 shadow-app-sm">
        <PaymentArtwork unavailable />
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
  const canceled = data.order.paymentState === "canceled";
  const expiredMessage = expired ? "O prazo do checkout terminou. Se você já pagou, a confirmação ainda pode chegar. Caso contrário, encerre a tentativa quando disponível para iniciar outra compra." : null;
  const grantedCredits = data.charge?.packageCreditGrant ?? 0;

  if (approved) {
    return (
      <section className="relative isolate overflow-hidden rounded-[1.75rem] border border-app-line bg-app-surface shadow-app-md">
        <div className="relative isolate overflow-hidden bg-app-success-soft px-5 py-7 text-center sm:px-8">
          {data.order.paymentState === "approved" && <ConfirmationEffect effect="premium-confetti" color="var(--app-success)" runKey={orderId} scoped />}
          <div className="relative mx-auto grid h-32 w-48 place-items-center">
            <div aria-hidden="true" className="absolute size-28 rounded-full border border-app-line bg-app-surface/65 shadow-app-sm"/>
            <div aria-hidden="true" className="absolute size-36 rounded-full border border-app-line opacity-60"/>
            <div className="relative motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:duration-700">{data.order.kind === "monthly" ? <PremiumCrown size={114}/> : <CreditCoins size={110}/>}</div>
            <span className="absolute bottom-1 right-8 grid size-10 place-items-center rounded-full border-4 border-app-success-soft bg-app-success text-app-canvas shadow-app-sm"><CheckCircle2 className="size-5" aria-hidden="true"/></span>
          </div>
          <p role="status" className="mt-3 text-xs font-semibold tracking-[0.16em] text-app-success-ink uppercase">Pagamento confirmado</p>
          <h1 className="mt-2 font-heading text-3xl font-semibold">{data.order.kind === "monthly" ? "Bem-vindo aos seus benefícios!" : "Tudo pronto para celebrar!"}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-app-ink-muted">Sua compra foi confirmada. Confira abaixo os detalhes e os próximos passos.</p>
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
      <PaymentArtwork unavailable={rejected || expired} />
      <span className={`grid size-12 place-items-center rounded-full ${rejected ? "bg-app-danger-soft text-app-danger-ink" : "bg-app-warning-soft text-app-warning-ink"}`}>
        {rejected ? <CircleAlert className="size-6" /> : <CreditCard className="size-6" />}
      </span>
      <h1 className="mt-4 font-heading text-2xl font-semibold">{canceled ? "Checkout cancelado" : rejected ? "Pagamento indisponível" : expired ? "Prazo do pedido encerrado" : "Estamos confirmando seu pagamento"}</h1>
      <p className="mt-2 text-sm text-app-ink-muted">
        {canceled ? "Esta tentativa foi encerrada. Você pode consultar o histórico ou escolher outra oferta." : rejected
          ? "Consulte os detalhes desta cobrança na sua conta do Mercado Pago."
          : expiredMessage ?? "A confirmação pode levar alguns instantes. Você pode fechar esta página: o pagamento continua sendo conferido em segundo plano e aparece no histórico. Voltar do checkout não confirma o pagamento."}
      </p>
      <div className="mt-4 rounded-app-xl border border-app-line bg-app-surface-muted p-4">
        <p className="text-xs text-app-ink-muted">{data.order.kind === "monthly" ? "Assinatura mensal" : "Compra de créditos"}</p>
        <p className="mt-1 break-words font-semibold">{data.order.planName}</p>
        <p className="mt-1 font-heading text-xl font-semibold tabular-nums">{formatBrl(data.order.amountCents)}</p>
      </div>
      <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap">
        <Button type="button" variant="outline" disabled={canceling} onClick={() => { setLoading(true); setVerification((value) => value + 1); }}>
          <RefreshCw /> Conferir pagamento
        </Button>
        {!canceling && !rejected && !expired && localDeadlinePassed !== null && !paymentId && data.order.checkoutUrl && (
          <a href={data.order.checkoutUrl} className={buttonVariants({ variant: "ghost" })}>Retomar checkout</a>
        )}
        {canCancel && !cancelConfirm && <Button type="button" variant="destructive" disabled={canceling} onClick={() => { setCancelError(""); setCancelConfirm(true); }}><XCircle aria-hidden="true"/>Cancelar checkout</Button>}
        {canceled && <Link href="/organizador/assinatura/ofertas" className={buttonVariants({ className: "min-h-11" })}>Escolher outra oferta</Link>}
        <Link href="/organizador/assinatura/pagamentos" className={buttonVariants({ variant: "ghost" })}>Ver minhas compras</Link>
      </div>
      {cancelConfirm && canCancel && <div className="mt-4 grid gap-3 rounded-app-xl border border-app-line p-4">
        <h2 className="font-semibold">Cancelar esta tentativa de compra?</h2>
        <p className="text-sm text-app-ink-muted">O Mercado Pago será consultado antes de encerrar o link. Se já houver um pagamento em análise ou concluído, o cancelamento não será realizado. Seu convite continuará salvo.</p>
        <div className="grid gap-2 sm:flex">
          <Button type="button" variant="destructive" disabled={canceling} onClick={() => void cancelCheckout()}>{canceling ? "Conferindo cancelamento…" : "Confirmar cancelamento"}</Button>
          <Button type="button" variant="outline" disabled={canceling} onClick={() => { setCancelConfirm(false); setCancelError(""); }}>Manter checkout</Button>
        </div>
      </div>}
      {cancelError && <p role="alert" className="mt-3 rounded-app-lg bg-app-danger-soft p-3 text-sm text-app-danger-ink">{cancelError}</p>}
      {data.order.eventId && <Link href={`/organizador/eventos/${data.order.eventId}`} className={buttonVariants({ variant: "ghost", className: "mt-3" })}>Voltar ao convite</Link>}
      {mfa.dialog}
    </section>
  );
}
