"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";

export function CheckoutButton({ planId, monthly, renewal = false }: { planId: string; monthly: boolean; testMode: boolean; renewal?: boolean }) {
  const [nonce, setNonce] = useState<string>();
  const [pending, setPending] = useState(false);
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
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.message ?? "Não foi possível abrir o checkout.");
      window.location.assign(result.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível abrir o checkout.");
      setPending(false);
    }
  }
  const label = renewal ? "Renovar meu plano" : monthly ? "Assinar plano" : "Comprar pacote";
  return <form onSubmit={open} className="space-y-3">
    {message && <p role="alert" className="text-sm text-app-danger-ink">{message}</p>}
    <Button type="submit" disabled={pending} size="lg" className="w-full">
      {pending ? "Abrindo checkout…" : label}
    </Button>
  </form>;
}
