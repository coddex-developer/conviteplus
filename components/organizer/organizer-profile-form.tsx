"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function OrganizerProfileForm({ name, phone = "" }: { name: string; phone?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const currentName = form.get("name");
    const currentPhone = String(form.get("phone") ?? "");
    setPending(true);
    try {
      const response = await fetch("/api/organizador/conta", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: currentName, phone: currentPhone }),
      });
      if (response.status === 401) { router.replace("/entrar"); return; }
      const data = await response.json() as { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Não foi possível salvar.");
      toast.success("Conta atualizada");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field htmlFor="organizer-own-name" label="Nome" required>
        <Input id="organizer-own-name" name="name" required minLength={2} maxLength={100} defaultValue={name} className="h-11" />
      </Field>
      <Field htmlFor="organizer-own-phone" label="Telefone (opcional)">
        <Input id="organizer-own-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} defaultValue={phone} className="h-11" />
      </Field>
      <p className="text-xs text-app-ink-muted">O telefone fica privado até você autorizar seu uso nos convites. Ao alterar o número, a autorização anterior é cancelada.</p>
      <Button type="submit" disabled={pending} className="min-h-11">{pending ? "Salvando…" : "Salvar perfil"}</Button>
    </form>
  );
}
