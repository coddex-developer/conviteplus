"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function AdminGuestForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setPending(true);
    try {
      const response = await fetch("/api/admin/convidados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.get("name"),
          email: values.get("email"),
          phone: values.get("phone"),
        }),
      });
      if (response.status === 401) { router.replace("/admin/entrar"); return; }
      const result = await response.json() as { id?: string; message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível cadastrar.");
      toast.success("Convidado cadastrado");
      form.reset();
      if (result.id) router.push(`/admin/convidados/${result.id}`);
      else router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível cadastrar.");
    } finally {
      setPending(false);
    }
  }

  return <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
    <Field htmlFor="guest-name" label="Nome" required className="sm:col-span-2">
      <Input id="guest-name" name="name" required minLength={2} maxLength={100} />
    </Field>
    <Field htmlFor="guest-email" label="E-mail" hint="Informe pelo menos e-mail ou telefone.">
      <Input id="guest-email" name="email" type="email" maxLength={254} />
    </Field>
    <Field htmlFor="guest-phone" label="Telefone" hint="Somente números e DDD.">
      <Input id="guest-phone" name="phone" inputMode="tel" maxLength={20} />
    </Field>
    <div className="sm:col-span-2"><Button disabled={pending} type="submit">{pending ? "Cadastrando…" : "Cadastrar convidado"}</Button></div>
  </form>;
}
