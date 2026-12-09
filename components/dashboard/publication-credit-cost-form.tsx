"use client";
import { AppSurface } from "@/components/ui/app-surfaces";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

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
    <AppSurface as="section" aria-labelledby="publication-credit-rule" className="min-w-0 p-0">
      <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden sm:px-4">
        <SlidersHorizontal aria-hidden="true" className="size-4 shrink-0 text-app-brand" />
        <span className="min-w-0 flex-1"><span id="publication-credit-rule" className="block text-sm font-semibold">Regra de publicação</span><span className="block text-xs text-app-ink-muted">{savedCost} {savedCost === 1 ? "crédito" : "créditos"} por publicação</span></span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted transition group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-app-line px-3 py-3 sm:px-4">
      <form onSubmit={save} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <Field label="Créditos por publicação" htmlFor="publicationCreditCost">
          <Input id="publicationCreditCost" name="publicationCreditCost" type="number" min={1} max={100} step={1} required
            value={cost} onChange={(event) => setCost(event.target.value)} disabled={pending}
            aria-describedby="publication-credit-hint" className="w-full" />
        </Field>
        <Button type="submit" disabled={pending || Number(cost) === savedCost}>
          {pending ? "Salvando…" : "Salvar regra"}
        </Button>
      </form>
      <p id="publication-credit-hint" className="text-sm text-app-ink-muted">
        De 1 a 100 créditos. A assinatura vigente tem prioridade e preserva o saldo avulso.
      </p>
      </div>
      </details>
    </AppSurface>
  );
}
