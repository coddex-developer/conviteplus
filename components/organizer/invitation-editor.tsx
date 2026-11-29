"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { InvitationAppearance, type InvitationAppearanceEvent } from "@/components/invitation-appearance";
import { INVITATION_BLOCKS, type InvitationDesign } from "@/lib/invitation-design";

const names = { message: "Mensagem", schedule: "Data e hora", venue: "Local" };
const templates = { classic: "Clássico", celebration: "Celebração", garden: "Jardim" };

export function InvitationEditor({ eventId, event, initial, revisions, initialVersion }: {
  eventId: string; event: InvitationAppearanceEvent; initial: InvitationDesign;
  revisions: { number: number; action: string }[]; initialVersion: number;
}) {
  const router = useRouter();
  const [design, setDesign] = useState(initial);
  const [version, setVersion] = useState(initialVersion);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const missing = INVITATION_BLOCKS.filter((block) => !design.blocks.includes(block));

  function move(index: number, direction: -1 | 1) {
    setDesign((current) => {
      const blocks = [...current.blocks];
      [blocks[index], blocks[index + direction]] = [blocks[index + direction], blocks[index]];
      return { ...current, blocks };
    });
  }

  async function save(action: "draft" | "publish" | "restore") {
    setBusy(true);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/personalizar`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "restore" ? { action, version, revision: selected } : { action, version, design }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setDesign(result.design);
      setVersion(result.version);
      toast.success(action === "publish" ? "Convite publicado" : "Rascunho salvo");
      router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível salvar."); }
    finally { setBusy(false); }
  }

  return <div className="grid items-start gap-5 lg:grid-cols-2">
    <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
      <Field label="Modelo" htmlFor="invitation-template"><Select id="invitation-template" value={design.template} onChange={(e) => setDesign({ ...design, template: e.target.value as InvitationDesign["template"] })}>
        {Object.entries(templates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </Select></Field>
      <Field label="Paleta" htmlFor="invitation-accent"><Select id="invitation-accent" value={design.accent ?? ""} onChange={(e) => setDesign({ ...design, accent: (e.target.value || undefined) as InvitationDesign["accent"] })}>
        <option value="">Do modelo</option><option value="classic">Dourado</option><option value="celebration">Rosa</option><option value="garden">Verde</option>
      </Select></Field>
      <Field label="Subtítulo" htmlFor="invitation-subtitle"><Input id="invitation-subtitle" value={design.subtitle} maxLength={120} onChange={(e) => setDesign({ ...design, subtitle: e.target.value })} /></Field>
      {design.blocks.includes("message") && <Field label="Mensagem" htmlFor="invitation-message"><Textarea id="invitation-message" value={design.message} maxLength={1200} onChange={(e) => setDesign({ ...design, message: e.target.value })} /></Field>}
      <div className="space-y-2">
        <h2 className="text-sm font-semibold">Ordem dos blocos</h2>
        {design.blocks.map((block, index) => <div key={block} className="flex items-center justify-between gap-2 rounded-app-md border border-app-line px-3 py-1">
          <span className="text-sm">{names[block]}</span><div className="flex gap-1">
            <Button type="button" size="icon" variant="ghost" aria-label={`Subir ${names[block]}`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label={`Descer ${names[block]}`} disabled={index + 1 === design.blocks.length} onClick={() => move(index, 1)}><ArrowDown /></Button>
            <Button type="button" size="icon" variant="ghost" aria-label={`Remover ${names[block]}`} disabled={design.blocks.length === 1} onClick={() => setDesign({ ...design, blocks: design.blocks.filter((item) => item !== block) })}><Minus /></Button>
          </div></div>)}
        {missing.map((block) => <Button type="button" variant="ghost" key={block} onClick={() => setDesign({ ...design, blocks: [...design.blocks, block] })}>Adicionar {names[block].toLowerCase()}</Button>)}
      </div>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" disabled={busy} onClick={() => void save("draft")}>Salvar rascunho</Button><Button type="button" disabled={busy} onClick={() => void save("publish")}>Publicar versão</Button></div>
      {revisions.length > 0 && <div className="space-y-2 border-t border-app-line pt-3">
        <Field label="Histórico de versões" htmlFor="invitation-version"><Select id="invitation-version" value={selected ?? ""} onChange={(e) => setSelected(Number(e.target.value) || null)}>
          <option value="">Selecione</option>{revisions.map(({ number, action }) => <option key={number} value={number}>Versão {number} · {action === "publish" ? "Publicação" : action === "restore" ? "Restauração" : "Rascunho"}</option>)}
        </Select></Field>
        <Button type="button" variant="outline" disabled={!selected || busy} onClick={() => void save("restore")}>Restaurar como rascunho</Button>
      </div>}
    </section>
    <div className="space-y-3 lg:sticky lg:top-5"><h2 className="font-heading text-lg font-semibold">Prévia</h2><InvitationAppearance design={design} event={event} /></div>
  </div>;
}
