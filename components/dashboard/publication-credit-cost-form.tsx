"use client";
import { AppSurface } from "@/components/ui/app-surfaces";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function PublicationCreditCostForm({ initialCost }: { initialCost: number }) {
  const [cost, setCost] = useState(String(initialCost));
  const [savedCost, setSavedCost] = useState(initialCost);
  const [pending, setPending] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const response = await fetch("/api/dashboard/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicationCreditCost: Number(cost) }),
      });
      const data = await response.json() as {
        message?: string;
        settings?: { billing?: { publicationCreditCost?: number } };
      };
      const updated = data.settings?.billing?.publicationCreditCost;
      if (!response.ok || updated === undefined) {
        throw new Error(data.message ?? "Não foi possível salvar a regra de publicação.");
      }
      setCost(String(updated));
      setSavedCost(updated);
      toast.success("Regra de publicação atualizada");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar a regra de publicação.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AppSurface as="section" aria-labelledby="publication-credit-rule" className="space-y-4 p-5">
      <h2 id="publication-credit-rule" className="font-heading text-lg font-semibold">Regra de publicação avulsa</h2>
      <form onSubmit={save} className="flex flex-wrap items-end gap-3">
        <Field label="Créditos consumidos por publicação" htmlFor="publicationCreditCost">
          <Input id="publicationCreditCost" name="publicationCreditCost" type="number" min={1} max={100} step={1} required
            value={cost} onChange={(event) => setCost(event.target.value)} disabled={pending}
            aria-describedby="publication-credit-hint" className="w-28" />
        </Field>
        <Button type="submit" disabled={pending || Number(cost) === savedCost}>
          {pending ? "Salvando…" : "Salvar regra"}
        </Button>
      </form>
      <p id="publication-credit-hint" className="text-sm text-app-ink-muted">
        De 1 a 100 créditos. A assinatura vigente tem prioridade e preserva o saldo avulso.
      </p>
    </AppSurface>
  );
}
