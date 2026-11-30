"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { toast } from "sonner";
import { PageSpinner } from "@/components/ui/page-spinner";

const defaults = { displayName: "", contactEmail: "", contactPhone: "", publicationCreditCost: 1 };

export function AdminSettingsClient() {
  const [profile, setProfile] = useState<typeof defaults | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/dashboard/settings", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json() as {
          profile?: Partial<typeof defaults>;
          billing?: { publicationCreditCost?: number };
        };
        setProfile({
          ...defaults,
          ...data.profile,
          publicationCreditCost: data.billing?.publicationCreditCost ?? 1,
        });
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [revision]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      ...Object.fromEntries(form),
      publicationCreditCost: Number(form.get("publicationCreditCost")),
    };
    setPending(true);
    try {
      const response = await fetch("/api/dashboard/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json() as {
        message?: string;
        settings?: {
          profile?: Partial<typeof defaults>;
          billing?: { publicationCreditCost?: number };
        };
      };
      if (!response.ok) throw new Error(data.message);
      setProfile({
        ...defaults,
        ...data.settings?.profile,
        publicationCreditCost: data.settings?.billing?.publicationCreditCost ?? 1,
      });
      toast.success("Configurações administrativas atualizadas");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setPending(false); }
  }

  return <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
    <h2 className="font-heading text-xl font-semibold">Configurações gerais e publicação</h2>
    {profile ? <form className="grid gap-4 sm:grid-cols-2" onSubmit={submit}>
      <Field label="Nome de exibição" htmlFor="displayName"><Input id="displayName" name="displayName" maxLength={100} defaultValue={profile.displayName} /></Field>
      <Field label="E-mail de contato" htmlFor="contactEmail"><Input id="contactEmail" name="contactEmail" type="email" defaultValue={profile.contactEmail} /></Field>
      <Field label="Telefone de contato" htmlFor="contactPhone"><Input id="contactPhone" name="contactPhone" type="tel" maxLength={30} defaultValue={profile.contactPhone} /></Field>
      <Field label="Créditos consumidos por publicação" htmlFor="publicationCreditCost" hint="Clientes mensais não usam créditos; este valor vale para publicações avulsas.">
        <Input id="publicationCreditCost" name="publicationCreditCost" type="number" min={1} max={100} required defaultValue={profile.publicationCreditCost} />
      </Field>
      <div className="flex items-end"><Button type="submit" disabled={pending}>Salvar perfil</Button></div>
    </form> : failed ? <Button type="button" variant="outline" onClick={() => { setFailed(false); setRevision((value) => value + 1); }}>Tentar carregar novamente</Button> : <PageSpinner mode="section" label="Carregando perfil" />}
  </section>;
}
