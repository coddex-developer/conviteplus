"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { MercadoPagoMode } from "@/lib/mercado-pago";

export function MercadoPagoSettings({ mode, checkedAt }: { mode: MercadoPagoMode; checkedAt?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/mercado-pago", { method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, accessToken: fields.get("accessToken"), webhookSecret: fields.get("webhookSecret") }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      form.reset();
      setMessage("Token validado e credenciais salvas.");
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setPending(false); }
  }

  return <form onSubmit={save} className="space-y-3 rounded-app-xl border border-app-line bg-app-surface p-5">
    <h2 className="font-heading text-xl font-semibold">{mode === "test" ? "Teste" : "Produção"}</h2>
    <p className="text-sm text-app-ink-muted">{checkedAt ? `Token validado em ${checkedAt}` : "Credenciais pendentes"}</p>
    <Field htmlFor={`${mode}-token`} label="Access Token" required>
      <Input id={`${mode}-token`} name="accessToken" type="password" minLength={16} maxLength={500} required autoComplete="new-password" />
    </Field>
    <Field htmlFor={`${mode}-webhook`} label="Segredo do webhook" required>
      <Input id={`${mode}-webhook`} name="webhookSecret" type="password" minLength={16} maxLength={500} required autoComplete="new-password" />
    </Field>
    {message && <p role="status" className="text-sm">{message}</p>}
    <Button type="submit" disabled={pending}>{pending ? "Validando…" : "Validar token e salvar"}</Button>
  </form>;
}
