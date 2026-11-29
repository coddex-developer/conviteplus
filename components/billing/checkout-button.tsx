"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function CheckoutButton({ planId, monthly, testMode }: { planId: string; monthly: boolean; testMode: boolean }) {
  const emailId = useId();
  const [email, setEmail] = useState("");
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
        body: JSON.stringify({ planId, nonce: key, ...(monthly && testMode ? { payerEmail: email.trim() } : {}) }),
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.message ?? "Não foi possível abrir o checkout.");
      window.location.assign(result.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível abrir o checkout.");
      setPending(false);
    }
  }
  return <form onSubmit={open} className="space-y-3">
    {monthly && testMode && <Field htmlFor={emailId} label="E-mail do comprador de teste" required>
      <Input id={emailId} type="email" required autoComplete="email" maxLength={254} value={email} disabled={pending} onChange={(e) => { setEmail(e.target.value); setNonce(undefined); }} />
    </Field>}
    {message && <p role="alert" className="text-sm">{message}</p>}
    <Button type="submit" disabled={pending}>
      {pending ? "Abrindo checkout…" : testMode
        ? monthly ? "Testar assinatura" : "Testar compra"
        : monthly ? "Assinar plano" : "Comprar publicação"}
    </Button>
  </form>;
}
