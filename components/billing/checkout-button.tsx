"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { PendingCheckoutDialog, type PendingCheckout } from "@/components/billing/pending-checkout-dialog";

export function CheckoutButton({ planId, monthly, renewal = false, appearance }: { planId: string; monthly: boolean; testMode: boolean; renewal?: boolean; appearance?: "gold" | "violet" }) {
  const [nonce, setNonce] = useState<string>();
  const [pending, setPending] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState<PendingCheckout | null>(null);
  const [message, setMessage] = useState("");

  async function open(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = nonce ?? crypto.randomUUID();
    setNonce(key);
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/organizador/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId, nonce: key, ...(renewal ? { purchaseContext: "renewal", intendedAction: "renew" } : {}) }),
      });
      const result = await response.json() as { url?: string; message?: string; code?: string; pendingCheckout?: PendingCheckout };
      if (result.code === "CHECKOUT_ALREADY_OPEN" && result.pendingCheckout) {
        setPendingCheckout(result.pendingCheckout);
        setPending(false);
        return;
      }
      if (result.code === "CHECKOUT_NONCE_USED") setNonce(undefined);
      if (!response.ok || !result.url) throw new Error(result.message ?? "Não foi possível abrir o checkout.");
      window.location.assign(result.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível abrir o checkout.");
      setPending(false);
    }
  }
  const label = renewal ? "Renovar meu plano" : monthly ? "Assinar plano" : "Comprar créditos";
  return <>
  <form onSubmit={open} className="space-y-3">
    {message && <p role="alert" className="text-sm text-app-danger-ink">{message}</p>}
    <Button type="submit" disabled={pending} size="lg" className={`w-full ${appearance === "gold" ? "bg-amber-400 text-amber-950 hover:bg-amber-300" : appearance === "violet" ? "bg-violet-700 text-white hover:bg-violet-600" : ""}`}>
      {pending ? "Abrindo checkout…" : label}
    </Button>
  </form>
  <PendingCheckoutDialog order={pendingCheckout} onClose={() => setPendingCheckout(null)} onCanceled={() => { setPendingCheckout(null); setNonce(undefined); setMessage(""); }} />
  </>;
}
