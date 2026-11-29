"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { toast } from "sonner";

type Feature = { key: string; title: string; description: string; enabled: boolean; reason: string; updatedAt: string | null; changedBy: string | null };

export function AdminFeatureControls({ features }: { features: Feature[] }) {
  return <div className="grid gap-4">{features.map((feature) => <FeatureControl key={feature.key + feature.updatedAt} feature={feature} />)}</div>;
}

function FeatureControl({ feature }: { feature: Feature }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const reason = new FormData(event.currentTarget).get("reason");
    setPending(true);
    try {
      const response = await fetch("/api/admin/funcionalidades", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: feature.key, enabled: !feature.enabled, reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      toast.success("Funcionalidade atualizada");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar.");
    } finally { setPending(false); }
  }
  return (
    <form onSubmit={submit} className="space-y-3 rounded-app-xl border border-app-line bg-app-surface p-5">
      <div className="flex flex-wrap justify-between gap-2"><h2 className="font-heading text-lg font-semibold">{feature.title}</h2><span className="text-sm font-medium">{feature.enabled ? "Ativada" : "Desativada"}</span></div>
      <p className="text-sm text-app-ink-muted">{feature.description}</p>
      {feature.updatedAt && <p className="break-words text-xs text-app-ink-muted">{new Date(feature.updatedAt).toLocaleString("pt-BR")} · {feature.changedBy} · {feature.reason}</p>}
      <Field label="Motivo da alteração" htmlFor={feature.key} required><Input name="reason" id={feature.key} minLength={5} maxLength={300} required /></Field>
      <Button type="submit" variant={feature.enabled ? "outline" : "default"} disabled={pending}>{pending ? "Aguarde…" : feature.enabled ? "Desativar" : "Ativar"}</Button>
    </form>
  );
}
