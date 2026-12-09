"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import type { InvitationDesign } from "@/lib/invitation-design";

type Revision = { number: number; action: string };

const actionLabels: Record<string, string> = { publish: "Publicação", restore: "Restauração", draft: "Salvamento" };

/** Histórico de versões e modelo reutilizável, migrados do antigo editor secundário para a revisão do Studio. */
export function StudioExtras({ eventId, design, onApplyDesign }: {
  eventId: string; design: InvitationDesign; onApplyDesign: (design: InvitationDesign) => void;
}) {
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [selected, setSelected] = useState("");
  const [applying, setApplying] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`/api/organizador/eventos/${eventId}/versoes`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json() as { revisions?: Revision[] };
        if (active && response.ok && data.revisions) setRevisions(data.revisions);
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [eventId]);

  async function applyRevision() {
    if (!selected) return;
    setApplying(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/versoes?numero=${selected}`, { cache: "no-store" });
      const data = await response.json() as { design?: InvitationDesign; message?: string };
      if (!response.ok || !data.design) throw new Error(data.message ?? "Não foi possível carregar a versão.");
      onApplyDesign(data.design);
      toast.success("Visual aplicado ao rascunho. Publique para atualizar o convite.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível carregar a versão.");
    } finally {
      setApplying(false);
    }
  }

  async function saveTemplate() {
    if (!templateName.trim()) { toast.error("Dê um nome ao modelo."); return; }
    setSavingTemplate(true);
    try {
      const response = await fetch("/api/organizador/modelos", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: templateName, design }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "Não foi possível salvar o modelo.");
      setTemplateName("");
      toast.success("Modelo reutilizável salvo");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar o modelo.");
    } finally {
      setSavingTemplate(false);
    }
  }

  return (
    <div className="space-y-4 rounded-[1.25rem] border border-app-line p-4">
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Salvar como modelo</h3>
        <p className="text-xs text-app-ink-muted">Benefício do plano mensal. Copia somente estrutura, visual, perguntas e textos.</p>
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Nome do modelo reutilizável" maxLength={100} value={templateName}
            onChange={(event) => setTemplateName(event.target.value)} placeholder="Ex.: Casamento 2027" />
          <Button type="button" variant="outline" disabled={savingTemplate} onClick={() => void saveTemplate()}>
            {savingTemplate ? "Salvando…" : "Salvar modelo"}
          </Button>
        </div>
      </div>
      {revisions.length > 0 && (
        <div className="space-y-2 border-t border-app-line pt-3">
          <h3 className="text-sm font-semibold">Versões do visual</h3>
          <div className="flex flex-wrap gap-2">
            <Select aria-label="Versão anterior do convite" value={selected} onChange={(event) => setSelected(event.target.value)}>
              <option value="">Selecione uma versão</option>
              {revisions.map(({ number, action }) => <option key={number} value={number}>Versão {number} · {actionLabels[action] ?? action}</option>)}
            </Select>
            <Button type="button" variant="outline" disabled={!selected || applying} onClick={() => void applyRevision()}>
              {applying ? "Carregando…" : "Aplicar no editor"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
