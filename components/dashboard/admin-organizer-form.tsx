"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function AdminOrganizerForm({ organizer }: { organizer?: { id: string; active: boolean } }) {
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setPending(true);
    try {
      const response = await fetch(organizer ? `/api/admin/organizadores/${organizer.id}` : "/api/admin/organizadores", {
        method: organizer ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(organizer
          ? { active: !organizer.active, reason: values.get("reason") }
          : { name: values.get("name"), email: values.get("email"), organizationName: values.get("organization") }),
      });
      if (response.status === 401) { router.replace("/admin/entrar"); return; }
      const result = await response.json() as { id?: string; message?: string; emailSent?: boolean };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível salvar.");
      form.reset();
      if (organizer) toast.success(organizer.active ? "Acesso suspenso" : "Acesso reativado");
      else {
        if (result.emailSent) toast.success("Organizador cadastrado e código enviado");
        else toast.warning("Cadastro concluído. Falha no envio do código.", { description: "O organizador pode solicitar outro código na página de acesso." });
        if (result.id) router.push(`/admin/organizadores/${result.id}`);
      }
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {organizer ? (
        <Field htmlFor="organizer-reason" label="Motivo da alteração" required className="sm:col-span-2">
          <Input id="organizer-reason" name="reason" required minLength={5} maxLength={300} />
        </Field>
      ) : (
        <>
          <Field htmlFor="organizer-name" label="Nome" required>
            <Input id="organizer-name" name="name" required minLength={2} maxLength={100} />
          </Field>
          <Field htmlFor="organization-name" label="Organização" required>
            <Input id="organization-name" name="organization" required minLength={2} maxLength={100} />
          </Field>
          <Field htmlFor="organizer-email" label="E-mail de acesso" required className="sm:col-span-2">
            <Input id="organizer-email" name="email" type="email" required maxLength={254} />
          </Field>
        </>
      )}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending} variant={organizer?.active ? "destructive" : "default"} className="min-h-11">
          {pending ? "Salvando…" : organizer ? organizer.active ? "Suspender acesso" : "Reativar acesso" : "Cadastrar organizador"}
        </Button>
      </div>
    </form>
  );
}
