"use client";

import { ControlButton, ControlInput } from "@/components/ui/controls";
import { useState } from "react";
import { Check, ChevronDown, Palette, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { INVITATION_FONTS, INVITATION_FONT_OPTIONS, INVITATION_PALETTES, designForTemplate, invitationContrastRatio, invitationReadableInk, type InvitationColors, type InvitationDesign } from "@/lib/invitation-design";
import { invitationFontVariables } from "@/lib/invitation-fonts";

const fields = [["background","Fundo"],["card","Card"],["text","Texto"],["button","Botões"]] as const;
const hex = /^#[0-9a-f]{6}$/i;
const names: Record<string,string> = { marfim:"Marfim",salvia:"Sálvia",papel:"Papel",coral:"Coral",noite:"Noite",azul:"Azul",mel:"Mel",lilas:"Lilás",champagne:"Champagne",aurora:"Aurora",esmeralda:"Esmeralda",neon:"Neon",rosa:"Rosé",oceano:"Oceano" };

function paletteName(colors: InvitationColors) {
  return Object.entries(INVITATION_PALETTES).find(([, candidate]) => fields.every(([key]) => colors[key].toLowerCase() === candidate[key].toLowerCase()))?.[0];
}
function Swatches({ colors }: { colors: InvitationColors }) {
  return <span aria-hidden="true" className="studio-visual-swatches">{fields.map(([key]) => <i key={key} style={{ backgroundColor: colors[key] }} />)}</span>;
}
function PaletteSelector({ design, onChange }: { design: InvitationDesign; onChange: (design: InvitationDesign) => void }) {
  const active = paletteName(design.colors);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"ready"|"custom">("ready");
  const [chosen, setChosen] = useState<string | undefined>(active);
  const [custom, setCustom] = useState<InvitationColors>(design.colors);
  const selected = tab === "ready" ? (chosen ? INVITATION_PALETTES[chosen] : undefined) : custom;
  const valid = Boolean(selected && fields.every(([key]) => hex.test(selected[key])));
  const preview = valid && selected ? selected : design.colors;
  const ratio = invitationContrastRatio(preview.text, preview.card);
  function changeOpen(next: boolean) {
    if (next) {
      setChosen(active);
      setCustom({ ...design.colors });
      setTab(active ? "ready" : "custom");
    }
    setOpen(next);
  }
  return <div className="space-y-2">
    <p className="text-sm font-semibold">Paleta de cores</p>
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger render={<ControlButton type="button" className="studio-visual-trigger" />}>
        <Palette className="size-5 shrink-0 text-app-brand-ink" aria-hidden="true" />
        <span className="min-w-0 flex-1 text-left"><strong className="block text-sm">{active ? names[active] || active : "Minha paleta"}</strong><Swatches colors={design.colors} /></span>
        <ChevronDown className="size-4 shrink-0 text-app-ink-muted" aria-hidden="true" />
      </DialogTrigger>
      <DialogContent className="studio-visual-dialog" showCloseButton>
        <DialogHeader className="pr-9"><DialogTitle>Escolha sua paleta</DialogTitle><DialogDescription>Selecione uma combinação pronta ou crie suas próprias cores. As alterações só serão aplicadas ao confirmar.</DialogDescription></DialogHeader>
        <div className="studio-tabs" aria-label="Tipo de paleta">
          <ControlButton type="button" className="studio-tab" aria-pressed={tab === "ready"} onClick={() => setTab("ready")}>Paletas prontas</ControlButton>
          <ControlButton type="button" className="studio-tab" aria-pressed={tab === "custom"} onClick={() => { if (tab === "ready" && chosen) setCustom({ ...INVITATION_PALETTES[chosen] }); setTab("custom"); }}>Personalizada</ControlButton>
        </div>
        <div className="studio-visual-scroll">
          {tab === "ready" ? <div className="grid grid-cols-2 gap-2">
            {Object.entries(INVITATION_PALETTES).map(([name,colors]) => <ControlButton type="button" key={name} aria-pressed={chosen === name} onClick={() => setChosen(name)} className="studio-palette-choice">
              <Swatches colors={colors} /><span className="flex items-center justify-between gap-1 text-sm font-semibold">{names[name] || name}{chosen === name && <Check className="size-4 text-app-brand-ink" aria-hidden="true" />}</span>
            </ControlButton>)}
          </div> : <div className="grid gap-2 sm:grid-cols-2">
            {fields.map(([key,label]) => <div key={key} className="flex items-center gap-3 rounded-xl border border-app-line p-2">
              <ControlInput type="color" aria-label={"Selecionar cor de " + label.toLowerCase()} className="h-11 w-12 shrink-0 cursor-pointer" value={hex.test(custom[key]) ? custom[key] : design.colors[key]} onChange={event => setCustom(prev => ({ ...prev, [key]:event.target.value }))} />
              <label className="min-w-0 flex-1 text-xs font-semibold">{label}<ControlInput aria-invalid={!hex.test(custom[key])} className="mt-1 block w-full rounded-md border border-app-line bg-app-surface px-2 py-1 font-mono text-sm uppercase" value={custom[key]} maxLength={7} placeholder="#000000" onChange={event => setCustom(prev => ({...prev,[key]:event.target.value}))} /></label>
            </div>)}
          </div>}
        </div>
        <div className="space-y-2">
          <div className="rounded-xl p-2" style={{backgroundColor:preview.background}}><div className="grid gap-2 rounded-lg p-3 text-center" style={{backgroundColor:preview.card,color:preview.text}}><p className="text-xs">VOCÊ ESTÁ CONVIDADO</p><p className="font-serif text-lg">Uma noite especial</p><span className="rounded-md px-2 py-2 text-sm font-semibold" style={{backgroundColor:preview.button,color:invitationReadableInk(preview.button)}}>Confirmar presença</span></div></div>
          {!valid ? <p className="text-xs text-app-ink-muted">Selecione uma paleta ou informe cores HEX válidas.</p> : <p className="text-xs text-app-ink-muted">Contraste do texto: {ratio.toFixed(1)}:1 · {ratio >= 4.5 ? "Adequado" : "Recomendamos aumentar o contraste."}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => { const original = designForTemplate(design,design.template).colors; setChosen(paletteName(original)); setCustom({...original}); setTab(paletteName(original) ? "ready" : "custom"); }}><RotateCcw />Restaurar</Button>
          <Button type="button" variant="outline" className="ml-auto" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button type="button" disabled={!valid} onClick={() => { if (!valid || !selected) return; onChange({...design,colors:{...selected}});setOpen(false); }}>Aplicar paleta</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}

type Font = InvitationDesign["titleFont"];
function FontSelector({ label, value, onChange }: { label:string; value:Font; onChange:(font:Font)=>void }) {
  const [open,setOpen] = useState(false);
  const [chosen,setChosen] = useState<Font>(value);
  return <div className={`space-y-2 ${invitationFontVariables}`}>
    <p className="text-sm font-semibold">{label}</p>
    <Dialog open={open} onOpenChange={next => { if(next) setChosen(value);setOpen(next); }}>
      <DialogTrigger render={<ControlButton type="button" className="studio-visual-trigger" />}>
        <span className="text-2xl shrink-0" style={{fontFamily:INVITATION_FONT_OPTIONS[value].family}}>Aa</span>
        <span className="flex-1 text-left text-sm font-medium">{INVITATION_FONT_OPTIONS[value].label}</span><ChevronDown className="size-4 shrink-0 text-app-ink-muted" aria-hidden="true"/>
      </DialogTrigger>
      <DialogContent className={`studio-visual-dialog ${invitationFontVariables}`}>
        <DialogHeader className="pr-9"><DialogTitle>{label}</DialogTitle><DialogDescription>Escolha uma fonte pela sua amostra visual.</DialogDescription></DialogHeader>
        <div className="studio-visual-scroll grid grid-cols-2 gap-2">
          {INVITATION_FONTS.map(font => <ControlButton key={font} type="button" className="invite-font-choice" aria-pressed={chosen === font} onClick={() => setChosen(font)}><span style={{fontFamily:INVITATION_FONT_OPTIONS[font].family}}>Celebre</span><small>{INVITATION_FONT_OPTIONS[font].label}</small>{chosen===font && <Check className="mx-auto size-4 text-app-brand-ink" aria-hidden="true"/>}</ControlButton>)}
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="button" onClick={() => {onChange(chosen);setOpen(false);}}>Aplicar fonte</Button></div>
      </DialogContent>
    </Dialog>
  </div>;
}
export function StudioVisualSelectors({design,onChange}:{design:InvitationDesign;onChange:(design:InvitationDesign)=>void}) {
  return <div className="grid gap-4">
    <PaletteSelector design={design} onChange={onChange}/>
    <div className="grid gap-3 sm:grid-cols-2"><FontSelector label="Fonte do título" value={design.titleFont} onChange={titleFont=>onChange({...design,titleFont})}/><FontSelector label="Fonte dos textos" value={design.bodyFont} onChange={bodyFont=>onChange({...design,bodyFont})}/></div>
  </div>;
}
