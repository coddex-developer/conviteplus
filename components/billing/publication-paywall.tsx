"use client";

import { ControlButton, ControlInput } from "@/components/ui/controls";
import { PlanDescription } from "@/components/billing/plan-description";
import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, CreditCard, Sparkles, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PendingCheckoutDialog, type PendingCheckout } from "@/components/billing/pending-checkout-dialog";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatBrl } from "@/lib/billing-display";
import { pendingCoverKey, uploadStoredCover, removeLocalCover } from "@/lib/studio-local-cover";

type Offer = {
  id: string;
  name: string;
  description: string;
  descriptionRich?: string | null;
  purchaseKind: "monthly" | "package";
  priceCents: number;
  periodDays: number;
  creditValidityDays: number | null;
  publicationPeriodDays: number;
  maxActiveEvents: number | null;
  peoplePerEvent: number;
};

type Entitlements = {
  code: string;
  message: string;
  publicationAllowed: boolean;
  benefitKind: "monthly" | "package" | null;
  subscriptionStatus: string;
  availableCredits: number;
  creditOptions: Array<{ chargeId: string; available: number; peoplePerEvent: number; validUntil: string | null }>;
  monthlyUsage: { used: number; limit: number | null };
  subscription: { planName: string; expiresAt: string } | null;
  currentPeopleCapacity: number;
  requiredPeopleCapacity: number;
  publicationCreditCost: number;
};

type PaywallResponse = {
  mode: "test" | "production";
  checkoutAvailability: Record<Offer["purchaseKind"], boolean>;
  entitlements: Entitlements;
  event?: {
    id: string;
    eventName: string;
    image: string;
    localCoverPending?: boolean;
    dateOfEvent: string;
    timeOfEvent: string;
    addressOfEvent: string;
    city: string;
    state: string;
  };
  offers: Offer[];
};

export function PublicationPaywall({
  eventId,
  open,
  onOpenChange,
}: {
  eventId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [data, setData] = useState<PaywallResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const checkoutInFlight=useRef(false);
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [autoPublish, setAutoPublish] = useState(true);
  const [error, setError] = useState("");
  const [imageProgress, setImageProgress] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let requestId = 0;
    let initial = true;
    async function load() {
      const current = ++requestId;
      try {
        const response = await fetch(`/api/organizador/checkout?eventId=${encodeURIComponent(eventId)}`, { cache: "no-store", signal: controller.signal });
        const result = await response.json() as PaywallResponse & { message?: string; code?: string };
        if (!response.ok) throw new Error(result.message ?? "Não foi possível consultar as ofertas.");
        if (controller.signal.aborted || current !== requestId) return;
        setData(result);
        setError("");
        const recommended = result.offers.find((offer) =>
          result.checkoutAvailability[offer.purchaseKind] &&
          result.entitlements.requiredPeopleCapacity <= offer.peoplePerEvent,
        );
        const firstLoad = initial;
        setSelectedPlan(previous => !firstLoad && result.offers.some(offer => offer.id === previous) ? previous : recommended?.id ?? null);
        initial = false;
      } catch (cause) {
        if (controller.signal.aborted || current !== requestId || !initial) return;
        setError(cause instanceof Error ? cause.message : "Não foi possível consultar as ofertas.");
      } finally {
        if (!controller.signal.aborted && current === requestId) setLoading(false);
      }
    }
    void load();
    window.addEventListener("conviteplus:billing-changed", load);
    window.addEventListener("focus", load);
    return () => {
      controller.abort();
      window.removeEventListener("conviteplus:billing-changed", load);
      window.removeEventListener("focus", load);
    };
  }, [eventId, open]);

  async function publishWithBenefit(kind: "monthly" | "package") {
    if (kind === "package" && (!data?.entitlements || !Number.isInteger(data.entitlements.publicationCreditCost))) {
      setError("Não foi possível confirmar o custo de publicação. Reabra esta tela.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const image = data?.event?.localCoverPending ? await uploadStoredCover(pendingCoverKey(eventId), setImageProgress) : undefined;
      const response = await fetch(`/api/organizador/eventos/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: true, benefitKind: kind, ...(kind === "package" ? { expectedPublicationCreditCost: data!.entitlements.publicationCreditCost } : {}), ...(image ? { image } : {}) }),
      });
      const result = await response.json() as { message?: string; code?: string; publicationCreditCost?: number };
      if (!response.ok) {
        if (result.code === "PUBLICATION_COST_CHANGED") {
          const cost = result.publicationCreditCost;
          if (typeof cost === "number" && Number.isInteger(cost) && cost >= 1 && cost <= 100) {
            setData(previous => previous ? { ...previous, entitlements: { ...previous.entitlements, publicationCreditCost: cost } } : previous);
          }
          window.dispatchEvent(new Event("conviteplus:billing-check"));
        }
        throw new Error(result.message ?? "Não foi possível publicar o convite.");
      }
      if (image) await removeLocalCover(pendingCoverKey(eventId)).catch(() => {});
      toast.success("Convite publicado");
      onOpenChange(false);
      window.dispatchEvent(new Event("conviteplus:billing-check"));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível publicar o convite.");
    } finally {
      setPending(false);
      setImageProgress(null);
    }
  }

  async function openCheckout(planId: string,retry=false) {
    if(checkoutInFlight.current)return;
    checkoutInFlight.current=true;
    setPending(true);
    setError("");
    try {
      const nonce = crypto.randomUUID();
      const response = await fetch("/api/organizador/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          nonce,
          eventId,
          purchaseContext: "publication",
          intendedAction: "publish",
          autoPublishRequested: autoPublish && !data?.event?.localCoverPending,
        }),
      });
      const result = await response.json() as { url?: string; orderId?: string; message?: string; code?: string; pendingCheckout?: PendingCheckout };
      if (result.code === "CHECKOUT_ALREADY_OPEN" && result.pendingCheckout) {
        setPendingCheckout(result.pendingCheckout);
        return retry ? result.pendingCheckout.reviewMessage || "A compra anterior ainda não pôde ser encerrada." : undefined;
      }
      if (!response.ok || !result.url) throw new Error(result.message ?? "Não foi possível abrir o checkout.");
      setPendingCheckout(null);
      window.location.assign(result.url);
    } catch (cause) {
      setPendingCheckout(null);
      setError(cause instanceof Error ? cause.message : "Não foi possível abrir o checkout.");
    } finally {checkoutInFlight.current=false;setPending(false);}
  }

  const entitlements = data?.entitlements;
  const event = data?.event;
  const selected = data?.offers.find((offer) => offer.id === selectedPlan) ?? null;
  const canUseMonthly = entitlements?.publicationAllowed && entitlements.benefitKind === "monthly";
  const hasMonthlyCoverage = entitlements?.subscriptionStatus === "active" ||
    entitlements?.subscriptionStatus === "cancellation_scheduled";
  const publicationCreditCost = entitlements?.publicationCreditCost ?? 1;
  const canUseCredit = Boolean(
    entitlements &&
    !hasMonthlyCoverage &&
    entitlements.availableCredits >= publicationCreditCost &&
    (entitlements.benefitKind === "package" || entitlements.code === "PLAN_LIMIT_REACHED")
  );

  return (
    <Dialog open={open} onOpenChange={next => { if (!pending) onOpenChange(next); }}>
      <DialogContent
        showCloseButton
        className="studio-publication-dialog max-w-4xl gap-0 overflow-y-auto rounded-[1.75rem] p-0"
      >
        <header className="border-b border-app-line bg-app-brand-soft px-5 py-5 pr-14 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-app-surface text-app-brand shadow-app-xs">
              <Sparkles className="size-6" />
            </span>
            <div>
              <DialogTitle className="text-xl">Seu convite está quase pronto!</DialogTitle>
              <DialogDescription className="mt-1">Escolha como deseja publicar e compartilhar momentos especiais.</DialogDescription>
            </div>
          </div>
        </header>

        <div className="max-h-[calc(92dvh-7.5rem)] overflow-y-auto p-5 cp-scrollbar sm:p-7">
          {loading ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1].map((item) => <div key={item} className="h-52 animate-pulse rounded-[1.25rem] bg-app-surface-muted" />)}
            </div>
          ) : error ? (
            <div className="rounded-[1.25rem] border border-app-danger/20 bg-app-danger-soft p-5">
              <p className="font-heading font-semibold text-app-danger-ink">Não foi possível continuar</p>
              <p className="mt-1 text-sm text-app-danger-ink">{error}</p>
              <Button type="button" variant="outline" className="mt-4" onClick={() => onOpenChange(false)}>Continuar editando</Button>
            </div>
          ) : entitlements && data ? (
            <div className="space-y-5">
              {event && (
                <article className="flex items-center gap-4 rounded-[1.25rem] border border-app-line bg-app-surface p-3">
                  <div className="size-20 shrink-0 rounded-[1rem] bg-app-surface-muted bg-cover bg-center"
                    style={event.image ? { backgroundImage: `url("${event.image}")` } : undefined} />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-[0.14em] text-app-brand-ink uppercase">Rascunho pronto</p>
                    <h2 className="mt-1 truncate font-heading text-lg font-semibold">{event.eventName}</h2>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-app-ink-muted">
                      <span className="inline-flex items-center gap-1"><CalendarDays className="size-3.5" />{event.dateOfEvent} · {event.timeOfEvent}</span>
                      <span className="inline-flex items-center gap-1"><UsersRound className="size-3.5" />{entitlements.currentPeopleCapacity} pessoa(s)</span>
                    </p>
                  </div>
                </article>
              )}

              {event?.localCoverPending && <div className="rounded-app-xl border border-app-line bg-app-surface-muted p-3 text-sm">A foto do convite está salva neste navegador. Ela será enviada ao publicar. Se você precisar contratar um plano, volte a este evento após o pagamento para finalizar a publicação. <Link className="font-semibold underline" href={`/organizador/eventos/${eventId}/editar`}>Abrir estúdio</Link></div>}

              {imageProgress !== null && <p role="status" className="text-sm text-app-ink-muted">Enviando foto · {imageProgress}%</p>}
              {canUseMonthly && (
                <article className="rounded-[1.25rem] border border-app-success/30 bg-app-success-soft p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold tracking-[0.14em] text-app-success-ink uppercase">Assinatura disponível</p>
                      <h2 className="mt-1 font-heading text-xl font-semibold">{entitlements.subscription?.planName ?? "Utilizar minha vaga mensal"}</h2>
                      <p className="mt-2 text-sm text-app-success-ink">
                        Uso atual: {entitlements.monthlyUsage.used} {entitlements.monthlyUsage.limit === null ? "eventos ativos · ilimitado" : `de ${entitlements.monthlyUsage.limit} eventos ativos`}.
                      </p>
                      {entitlements.subscription?.expiresAt && <p className="mt-1 text-xs text-app-success-ink">Cobertura vigente até {new Date(entitlements.subscription.expiresAt).toLocaleDateString("pt-BR")}.</p>}
                    </div>
                    <Check className="size-6 shrink-0 text-app-success" />
                  </div>
                  <Button type="button" className="mt-4 min-h-11" disabled={pending} onClick={() => void publishWithBenefit("monthly")}>
                    Publicar pelo plano
                  </Button>
                </article>
              )}

              {canUseCredit && (
                <article className="rounded-[1.25rem] border border-app-accent/25 bg-app-accent-soft p-5">
                  <p className="text-xs font-semibold tracking-[0.14em] text-app-accent-ink uppercase">Crédito disponível</p>
                  <h2 className="mt-1 font-heading text-xl font-semibold">
                    Utilizar {publicationCreditCost} crédito(s) avulso(s)
                  </h2>
                  <p className="mt-2 text-sm text-app-accent-ink">
                    <CreditOdometer value={entitlements.availableCredits} /> crédito(s) disponível(is) · restará{" "}
                    <CreditOdometer value={Math.max(0, entitlements.availableCredits - publicationCreditCost)} /> após publicar.
                  </p>
                  {entitlements.creditOptions[0]?.validUntil && <p className="mt-1 text-xs text-app-accent-ink">Crédito válido até {new Date(entitlements.creditOptions[0].validUntil).toLocaleDateString("pt-BR")}.</p>}
                  <Button type="button" className="mt-4 min-h-11" disabled={pending} onClick={() => void publishWithBenefit("package")}>
                    Publicar por {publicationCreditCost} crédito(s)
                  </Button>
                </article>
              )}

              {!entitlements.publicationAllowed && hasMonthlyCoverage && (
                <div className="space-y-2 rounded-app-xl border border-app-line bg-app-surface-muted p-4">
                  <p className="text-sm text-app-ink">{entitlements.message}</p>
                  <Link className="inline-flex min-h-10 items-center text-sm font-semibold text-app-brand-ink hover:underline"
                    href="/organizador/assinatura">Gerenciar assinatura</Link>
                </div>
              )}

              {!entitlements.publicationAllowed && !hasMonthlyCoverage && (
                <div className="grid gap-3 md:grid-cols-2">
                  {data.offers.length === 0 && <p className="col-span-full text-sm text-app-ink-muted">Ainda não há ofertas de publicação disponíveis.</p>}
                  {data.offers.map((offer) => {
                    const compatible = offer.peoplePerEvent >= entitlements.requiredPeopleCapacity;
                    const available = data.checkoutAvailability[offer.purchaseKind];
                    const selectable = available && compatible;
                    const selectedOffer = selectedPlan === offer.id;
                    return (
                      <ControlButton
                        type="button"
                        key={offer.id}
                        disabled={!selectable}
                        onClick={() => setSelectedPlan(offer.id)}
                        className={`relative rounded-[1.25rem] border p-5 text-left transition ${selectedOffer ? "border-app-brand bg-app-brand-soft/70 shadow-app-sm" : "border-app-line bg-app-surface"} ${selectable ? "cursor-pointer" : "cursor-not-allowed opacity-55"}`}
                      >
                        {selectedOffer && selectable && <span className="absolute right-4 top-4 grid size-7 place-items-center rounded-full bg-app-brand text-app-brand-fg"><Check className="size-4" /></span>}
                        <p className="text-xs font-semibold tracking-[0.12em] text-app-brand-ink uppercase">
                          {offer.purchaseKind === "monthly" ? "Assinatura mensal" : "Compra avulsa"}
                        </p>
                        <h3 className="mt-2 pr-8 font-heading text-xl font-semibold">{offer.name}</h3>
                        <PlanDescription description={offer.description} rich={offer.descriptionRich} className="mt-2 text-app-ink-muted" />
                        <p className="mt-4 font-heading text-2xl font-semibold">{formatBrl(offer.priceCents)}{offer.purchaseKind === "monthly" && <span className="text-sm font-normal text-app-ink-muted"> / mês</span>}</p>
                        <ul className="mt-3 space-y-1 text-sm text-app-ink-muted">
                          <li>{offer.purchaseKind === "package" ? `${offer.maxActiveEvents} crédito(s) de publicação` : offer.maxActiveEvents === null ? "Eventos ativos ilimitados" : `${offer.maxActiveEvents} evento(s) ativo(s)`}</li>
                          <li>Até {offer.peoplePerEvent} pessoas por evento</li>
                          {offer.purchaseKind === "package" && <li>Créditos e publicação sem prazo financeiro de validade</li>}
                        </ul>
                        {!available && <p className="mt-3 text-xs font-semibold text-app-ink-muted">Contratação indisponível.</p>}
                        {available && !compatible && <p className="mt-3 text-xs font-semibold text-app-danger-ink">Não comporta a quantidade atual de pessoas.</p>}
                      </ControlButton>
                    );
                  })}
                </div>
              )}

              {!entitlements.publicationAllowed && !hasMonthlyCoverage && selected && data.checkoutAvailability[selected.purchaseKind] && (
                <div className="space-y-4 rounded-[1.25rem] border border-app-line bg-app-surface-muted/50 p-4">
                  {!event?.localCoverPending && <label className="flex min-h-11 items-center gap-3 text-sm">
                    <ControlInput type="checkbox" checked={autoPublish} onChange={(event) => setAutoPublish(event.target.checked)} />
                    Publicar meu convite automaticamente após a confirmação
                  </label>}
                  <p className="text-xs leading-5 text-app-ink-muted">
                    Você será redirecionado ao Mercado Pago. Nenhuma cobrança será feita sem concluir a autorização no ambiente do provedor.
                  </p>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>Continuar editando</DialogClose>
                    <Button type="button" className="min-h-11" disabled={pending} onClick={() => void openCheckout(selected.id)}>
                      <CreditCard /> {selected.purchaseKind === "monthly" ? "Assinar plano" : "Comprar publicação"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </div>
        <PendingCheckoutDialog order={pendingCheckout} onRetry={async()=>selectedPlan?openCheckout(selectedPlan,true):"Escolha uma oferta para continuar."} onClose={() => setPendingCheckout(null)} onCanceled={() => { setPendingCheckout(null); setError(""); }} />
      </DialogContent>
    </Dialog>
  );
}
