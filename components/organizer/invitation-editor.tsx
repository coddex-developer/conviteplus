"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { InvitationAppearance, type InvitationAppearanceEvent } from "@/components/invitation-appearance";
import {
  INVITATION_BLOCKS,
  INVITATION_EFFECTS,
  INVITATION_ORNAMENTS,
  INVITATION_PALETTES,
  INVITATION_TEMPLATE_CATALOG,
  designForTemplate,
  type InvitationDesign,
} from "@/lib/invitation-design";

const names = { message: "Mensagem", schedule: "Data e hora", venue: "Local" };

export function InvitationEditor({ eventId, event, initial, revisions, initialVersion }: {
  eventId: string; event: InvitationAppearanceEvent; initial: InvitationDesign;
  revisions: { number: number; action: string }[]; initialVersion: number;
}) {
  const router = useRouter();
  const [design, setDesign] = useState(initial);
  const [version, setVersion] = useState(initialVersion);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [savingTemplate, setSavingTemplate] = useState(false);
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

  async function saveTemplate() {
    if (!templateName.trim()) {
      toast.error("Dê um nome ao modelo.");
      return;
    }
    setSavingTemplate(true);
    try {
      const response = await fetch("/api/organizador/modelos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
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

  return <div className="grid items-start gap-5 lg:grid-cols-2">
    <section className="space-y-4 rounded-app-xl border border-app-line bg-app-surface p-5">
      <Field label="Modelo" htmlFor="invitation-template"><Select id="invitation-template" value={design.template} onChange={(e) => setDesign(designForTemplate(design, e.target.value as InvitationDesign["template"]))}>
        {INVITATION_TEMPLATE_CATALOG.map((template) => <option key={template.id} value={template.id}>{template.label}</option>)}
        {(["classic", "celebration", "garden"] as const).map((key) => <option key={key} value={key}>Modelo antigo · {key}</option>)}
      </Select></Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Paleta</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Object.entries(INVITATION_PALETTES).map(([name, colors]) => <button key={name} type="button" className="rounded-app-lg border border-app-line p-2 text-left text-xs font-semibold capitalize" onClick={() => setDesign({ ...design, colors: { ...colors } })}>
            <span className="mb-2 flex overflow-hidden rounded-full">{Object.values(colors).map((color) => <span key={color} className="h-4 flex-1" style={{ backgroundColor: color }} />)}</span>{name}
          </button>)}
        </div>
      </fieldset>
      <Field label="Subtítulo" htmlFor="invitation-subtitle"><Input id="invitation-subtitle" value={design.subtitle} maxLength={120} onChange={(e) => setDesign({ ...design, subtitle: e.target.value })} /></Field>
      {design.blocks.includes("message") && <Field label="Mensagem" htmlFor="invitation-message"><Textarea id="invitation-message" value={design.message} maxLength={1200} onChange={(e) => setDesign({ ...design, message: e.target.value })} /></Field>}
      <Field label="Mensagem de atenção" htmlFor="invitation-attention"><Textarea id="invitation-attention" value={design.attentionMessage} maxLength={500} onChange={(e) => setDesign({ ...design, attentionMessage: e.target.value })} /></Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Largura da foto" htmlFor="invitation-photo-width"><Input id="invitation-photo-width" type="range" min={40} max={100} value={design.photoWidth} onChange={(e) => setDesign({ ...design, photoWidth: Number(e.target.value) })} /></Field>
        <Field label="Enquadramento vertical" htmlFor="invitation-photo-position"><Input id="invitation-photo-position" type="range" min={0} max={100} value={design.photoPositionY} onChange={(e) => setDesign({ ...design, photoPositionY: Number(e.target.value) })} /></Field>
        <Field label="Adorno" htmlFor="invitation-ornament"><Select id="invitation-ornament" value={design.ornament} onChange={(e) => setDesign({ ...design, ornament: e.target.value as InvitationDesign["ornament"] })}>{INVITATION_ORNAMENTS.map((value) => <option key={value} value={value}>{value === "none" ? "Nenhum" : value === "leaves" ? "Folhas" : "Flores"}</option>)}</Select></Field>
        <Field label="Efeito" htmlFor="invitation-effect"><Select id="invitation-effect" value={design.effect} onChange={(e) => setDesign({ ...design, effect: e.target.value as InvitationDesign["effect"] })}>{INVITATION_EFFECTS.map((value) => <option key={value} value={value}>{value === "none" ? "Sem efeito" : value}</option>)}</Select></Field>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={design.curvedCover} onChange={(e) => setDesign({ ...design, curvedCover: e.target.checked })} /> Capa com recorte curvo</label>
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
      <div className="space-y-2 border-t border-app-line pt-4">
        <h2 className="text-sm font-semibold">Salvar como modelo</h2>
        <p className="text-xs text-app-ink-muted">Benefício do plano mensal. Copia somente estrutura, visual, perguntas e textos.</p>
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Nome do modelo reutilizável" maxLength={100} value={templateName} onChange={(event) => setTemplateName(event.target.value)} placeholder="Ex.: Casamento 2027" />
          <Button type="button" variant="outline" disabled={savingTemplate} onClick={() => void saveTemplate()}>{savingTemplate ? "Salvando…" : "Salvar modelo"}</Button>
        </div>
      </div>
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
