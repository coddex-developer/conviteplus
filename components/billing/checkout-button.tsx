"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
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
  const requiresEmail = monthly && testMode;
  const label = monthly ? "Assinar plano" : "Comprar pacote";
  const form = <form onSubmit={open} className="space-y-3">
    {requiresEmail && <Field htmlFor={emailId} label="E-mail da conta usada no pagamento" required>
      <Input id={emailId} type="email" required autoComplete="email" maxLength={254} value={email} disabled={pending} onChange={(e) => { setEmail(e.target.value); setNonce(undefined); }} />
    </Field>}
    {message && <p role="alert" className="text-sm text-app-danger-ink">{message}</p>}
    <Button type="submit" disabled={pending} size="lg" className="w-full">
      {pending ? "Abrindo checkout…" : requiresEmail ? "Continuar para pagamento" : label}
    </Button>
  </form>;

  if (!requiresEmail) return form;

  return (
    <Dialog>
      <DialogTrigger render={<Button size="lg" className="w-full" />}>{label}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Continuar com a assinatura</DialogTitle>
          <DialogDescription>Informe o e-mail da conta Mercado Pago que será usada para autorizar o pagamento.</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
