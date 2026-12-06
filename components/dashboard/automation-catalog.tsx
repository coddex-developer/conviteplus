"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

export type AutomationRow = {
  type: string; label: string; category: string; audience: string; trigger: string;
  essential: boolean; enabled: boolean; delayMinutes: number; lastRun: string | null;
  counts: Record<string, number>; preview: string;
};

const categoryLabels: Record<string, string> = { transactional: "Transacional", security: "Segurança", event: "Evento", commercial: "Comercial" };

async function call(body: Record<string, unknown>) {
  const response = await fetch("/api/admin/automacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({})) as { message?: string };
  if (!response.ok) throw new Error(data.message ?? "Não foi possível concluir a ação.");
  return data;
}

export function AutomationCatalog({ rows }: { rows: AutomationRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [preview, setPreview] = useState<AutomationRow | null>(null);

  async function run(key: string, body: Record<string, unknown>, success: string) {
    setBusy(key);
    try {
      await call(body);
      toast.success(success);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <article key={row.type} className="space-y-3 rounded-[1.25rem] border border-app-line bg-app-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-semibold">{row.label}</h3>
              <p className="text-sm text-app-ink-muted">{row.trigger} · {row.audience}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="warning">{categoryLabels[row.category] ?? row.category}</Badge>
              {row.essential && <Badge tone="success">Essencial</Badge>}
              <Badge tone={row.enabled ? "success" : "danger"}>{row.enabled ? "Ativa" : "Desativada"}</Badge>
            </div>
          </div>
          <p className="text-xs text-app-ink-muted">
            Última aceita pelo SMTP: {row.lastRun ?? "nunca"} · agendadas {row.counts.scheduled ?? 0} · aceitas {row.counts.accepted ?? 0} · falhas {row.counts.failed ?? 0} · canceladas {row.counts.cancelled ?? 0} · suprimidas {row.counts.suppressed ?? 0} · incertas {row.counts.uncertain ?? 0}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            {!row.essential && (
              <Button type="button" size="sm" variant="outline" disabled={busy === `t:${row.type}`}
                onClick={() => void run(`t:${row.type}`, { action: "settings", type: row.type, enabled: !row.enabled }, row.enabled ? "Automação desativada" : "Automação ativada")}>
                {row.enabled ? "Desativar" : "Ativar"}
              </Button>
            )}
            {!row.essential && <form className="flex items-end gap-2" onSubmit={(event) => {
              event.preventDefault();
              const minutes = Number(new FormData(event.currentTarget).get("delay"));
              void run(`d:${row.type}`, { action: "settings", type: row.type, delayMinutes: minutes }, "Atraso atualizado");
            }}>
              <label className="text-xs text-app-ink-muted">Atraso (min)
                <Input name="delay" type="number" min={0} max={129600} defaultValue={row.delayMinutes} className="mt-1 h-9 w-28" />
              </label>
              <Button type="submit" size="sm" variant="outline" disabled={busy === `d:${row.type}`}>Salvar</Button>
            </form>}
            <Button type="button" size="sm" variant="ghost" onClick={() => setPreview(preview?.type === row.type ? null : row)}>
              {preview?.type === row.type ? "Ocultar prévia" : "Prévia"}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={busy === `s:${row.type}`}
              onClick={() => void run(`s:${row.type}`, { action: "test", type: row.type }, "Teste enviado ao contato do administrador")}>
              Enviar teste
            </Button>
          </div>
          {preview?.type === row.type && (
            <iframe title={`Prévia de ${row.label}`} sandbox="" srcDoc={row.preview} className="h-[28rem] w-full rounded-xl border border-app-line bg-white" />
          )}
        </article>
      ))}
    </div>
  );
}

export function RetryButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        await call({ action: "retry", id });
        toast.success("Falha reprocessada");
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível reprocessar.");
      } finally {
        setBusy(false);
      }
    }}>Reprocessar</Button>
  );
}
