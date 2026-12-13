"use client";

import { useRef, useState, type FormEvent } from "react";
import type { PlanAppearance } from "@/lib/billing/plan-appearance";
import { Button } from "@/components/ui/button";
import { PendingCheckoutDialog, type PendingCheckout } from "@/components/billing/pending-checkout-dialog";

export function CheckoutButton({ planId, monthly, renewal = false, appearance }: { planId: string; monthly: boolean; testMode: boolean; renewal?: boolean; appearance?: PlanAppearance }) {
  const inFlight=useRef(false);
  const [pending, setPending] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [message, setMessage] = useState("");

  async function open(event?: FormEvent<HTMLFormElement>,retry=false) {
    event?.preventDefault();
    if(inFlight.current)return;
    inFlight.current=true;
    const key=crypto.randomUUID();
    setPending(true);
    setMessage("");
    try {
      async function attempt(attemptNonce:string) {
        const response=await fetch("/api/organizador/checkout",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({planId,nonce:attemptNonce,...(renewal?{purchaseContext:"renewal",intendedAction:"renew"}:{})}),
        });
        const result=await response.json() as {url?:string;message?:string;code?:string;pendingCheckout?:PendingCheckout};
        return {response,result};
      }
      let {response,result}=await attempt(key);
      if(result.code==="CHECKOUT_NONCE_USED"){
        const nextKey=crypto.randomUUID();
        ({response,result}=await attempt(nextKey));
      }
      if (result.code === "CHECKOUT_ALREADY_OPEN" && result.pendingCheckout) {
        setPendingCheckout(result.pendingCheckout);
        return retry ? result.pendingCheckout.reviewMessage || "A compra anterior ainda não pôde ser encerrada." : undefined;
      }
      if (result.code === "CHECKOUT_NONCE_USED") setPendingCheckout(null);
      if (!response.ok || !result.url) throw new Error(result.message ?? "Não foi possível abrir o checkout.");
      setPendingCheckout(null);
      window.location.assign(result.url);
    } catch (error) {
      setPendingCheckout(null);
      setMessage(error instanceof Error ? error.message : "Não foi possível abrir o checkout.");
    } finally {inFlight.current=false;setPending(false);}
  }
  const label = renewal ? "Renovar meu plano" : monthly ? "Assinar plano" : "Comprar créditos";
  return <>
  <form onSubmit={event=>{void open(event);}} className="space-y-3">
    {message && <p role="alert" className="text-sm text-app-danger-ink">{message}</p>}
    <Button type="submit" disabled={pending} size="lg" className={`w-full ${appearance ? `cp-plan-${appearance} cp-plan-purchase` : ""}`}>
      {pending ? "Abrindo checkout…" : label}
    </Button>
  </form>
  <PendingCheckoutDialog order={pendingCheckout} onRetry={()=>open(undefined,true)} onClose={() => setPendingCheckout(null)} onCanceled={() => { setPendingCheckout(null); setMessage(""); }} />
  </>;
}
