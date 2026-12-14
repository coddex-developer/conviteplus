"use client";

import { ControlButton, ControlSelect } from "@/components/ui/controls";
import { useState, type CSSProperties } from "react";
import { CalendarDays, Check, ChevronDown, MailOpen, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { InvitationOpening } from "@/components/invitation-opening";
import { InvitationAmbientBackground } from "@/components/invitation-ambient-background";
import { InvitationDateDisplay } from "@/components/invitation-appearance";
import { dateStringInTimeZone, DEFAULT_TIME_ZONE } from "@/lib/timezone";
import { INVITATION_BACKGROUND_MOTIONS, type InvitationDesign } from "@/lib/invitation-design";

const dateOptions = [
  { value: "date", label: "Data tradicional", description: "Exibe a data e o horário do evento." },
  { value: "countdown", label: "Contagem regressiva", description: "Mostra quanto tempo falta para celebrar." },
  { value: "both", label: "Data e contagem regressiva", description: "Combina a data com um contador em tempo real." },
] as const;
const openingOptions = [
  { value: "none", label: "Sem abertura", description: "O convite aparece imediatamente." },
  { value: "envelope", label: "Envelope interativo", description: "Arraste o lacre para cima e veja o convite sair do envelope." },
  { value: "magic", label: "Revelação mágica", description: "Deslize a estrela para revelar o convite com partículas de brilho." },
  { value: "can", label: "Abrir latinha", description: "Toque no lacre para ouvir a abertura e revelar o convite." },
  { value: "pumpkin", label: "Cortar abóboras", description: "Deslize sobre três abóboras lançadas na tela para revelar o convite." },
  { value: "balloons", label: "Estourar balões", description: "Toque ou deslize sobre cinco balões coloridos, com som e confetes, para revelar o convite." },
  { value: "christmas-star", label: "Acender estrela de Natal", description: "Descubra o que falta na árvore. Toque no topo para fazer surgir a estrela e abrir o convite." },
] as const;

const backgroundLabels: Record<InvitationDesign["backgroundMotion"], string> = {
  none: "Sem animação", snow: "Neve suave", gold: "Luzes douradas", "snow-gold": "Neve e luzes douradas", petals: "Pétalas flutuantes", neon: "Luzes neon", stars: "Estrelas cintilantes", bubbles: "Bolhas", fireflies: "Vagalumes", hearts: "Corações flutuantes",
};

export function StudioExperienceSelectors({ design, onChange, eventDate, eventTime }: { design: InvitationDesign; onChange: (design: InvitationDesign) => void; eventDate?: string; eventTime?: string }) {
  const [dateOpen, setDateOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [backgroundOpen, setBackgroundOpen] = useState(false);
  const [backgroundReplay, setBackgroundReplay] = useState(0);
  const [date, setDate] = useState(design.dateDisplay);
  const [opening, setOpening] = useState(design.opening);
  const [sampleDate, setSampleDate] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [replay, setReplay] = useState(0);
  const sampleStyle = { "--invitation-accent": design.colors.button, "--invitation-text": design.colors.text, "--invitation-card": design.colors.card, background: design.colors.card, color: design.colors.text } as CSSProperties;
  function resetOpening() { setRevealed(false); setReplay(v=>v+1); }
  return <div className="grid gap-4 sm:grid-cols-2">
    <div className="space-y-2">
      <p className="text-sm font-semibold">Apresentação da data</p>
      <Dialog open={dateOpen} onOpenChange={open=>{if(open){setDate(design.dateDisplay);setSampleDate(eventDate || dateStringInTimeZone(DEFAULT_TIME_ZONE,new Date(Date.now()+14*86400000)));}setDateOpen(open);}}>
        <DialogTrigger render={<ControlButton type="button" className="studio-visual-trigger"/>}><CalendarDays aria-hidden="true" className="size-5 shrink-0 text-app-brand-ink"/><span className="min-w-0 flex-1 text-left text-sm font-medium">{dateOptions.find(o=>o.value===design.dateDisplay)?.label}</span><ChevronDown aria-hidden="true" className="size-4 shrink-0"/></DialogTrigger>
        <DialogContent className="studio-visual-dialog">
          <DialogHeader className="pr-9"><DialogTitle>Como deseja apresentar a data?</DialogTitle><DialogDescription>Selecione uma opção. Os exemplos usam a data e o horário informados no evento, quando disponíveis.</DialogDescription></DialogHeader>
          <div className="grid gap-3">
            {dateOptions.map(option=><div key={option.value} className={`studio-experience-choice ${date===option.value?"is-selected":""}`}>
              <ControlButton type="button" aria-pressed={date===option.value} className="grid w-full gap-1 text-left" onClick={()=>setDate(option.value)}><span className="flex items-center justify-between gap-2 font-semibold">{option.label}{date===option.value&&<Check aria-hidden="true" className="size-4 shrink-0 text-app-brand-ink"/>}</span><span className="text-xs text-app-ink-muted">{option.description}</span></ControlButton>
              <div className="rounded-xl p-3 text-center" style={sampleStyle}><InvitationDateDisplay mode={option.value} date={sampleDate} time={eventTime || "19:00"}/></div>
            </div>)}
          </div>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={()=>setDateOpen(false)}>Cancelar</Button><Button type="button" onClick={()=>{onChange({...design,dateDisplay:date,blocks:design.blocks.includes("schedule")?design.blocks:[...design.blocks,"schedule"]});setDateOpen(false);}}>Aplicar</Button></div>
        </DialogContent>
      </Dialog>
    </div>
    <div className="space-y-2">
      <p className="text-sm font-semibold">Abertura interativa</p>
      <Dialog open={openingOpen} onOpenChange={open=>{if(open){setOpening(design.opening);resetOpening();}setOpeningOpen(open);}}>
        <DialogTrigger render={<ControlButton type="button" className="studio-visual-trigger"/>}><MailOpen aria-hidden="true" className="size-5 shrink-0 text-app-brand-ink"/><span className="min-w-0 flex-1 text-left text-sm font-medium">{openingOptions.find(o=>o.value===design.opening)?.label}</span><ChevronDown aria-hidden="true" className="size-4 shrink-0"/></DialogTrigger>
        <DialogContent className="studio-visual-dialog">
          <DialogHeader className="pr-9"><DialogTitle>Como deseja abrir o convite?</DialogTitle><DialogDescription>Escolha uma experiência e experimente o gesto abaixo antes de aplicar.</DialogDescription></DialogHeader>
          <div className="grid gap-2">
            {openingOptions.map(option=><ControlButton key={option.value} type="button" aria-pressed={opening===option.value} className="studio-palette-choice" onClick={()=>{setOpening(option.value);resetOpening();}}><span className="flex items-center justify-between gap-2 font-semibold">{option.label}{opening===option.value&&<Check aria-hidden="true" className="size-4 shrink-0 text-app-brand-ink"/>}</span><span className="text-xs text-app-ink-muted">{option.description}</span></ControlButton>)}
          </div>
          <div className="overflow-hidden rounded-xl border border-app-line">
            {opening!=="none"&&!revealed ? <InvitationOpening key={replay} mode={opening} colors={design.colors} title="Uma noite especial" compact onReveal={()=>setRevealed(true)}/> : <div className="invite-revealed space-y-2 p-6 text-center" style={sampleStyle}><p className="text-xs uppercase tracking-widest">Você está convidado</p><p className="font-serif text-2xl">Uma noite especial</p><p>Uma celebração inesquecível.</p></div>}
          </div>
          {opening!=="none"&&revealed&&<Button type="button" variant="ghost" onClick={resetOpening}><RotateCcw/>Testar novamente</Button>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={()=>setOpeningOpen(false)}>Cancelar</Button><Button type="button" onClick={()=>{onChange({...design,opening});setOpeningOpen(false);}}>Aplicar</Button></div>
        </DialogContent>
      </Dialog>
    </div>
    <div className="space-y-2 sm:col-span-2">
      <label htmlFor="studio-background-motion" className="block text-sm font-semibold">Fundo animado</label>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <ControlSelect className="min-w-0 flex-1 basis-36" id="studio-background-motion" value={design.backgroundMotion} onChange={event=>onChange({...design,backgroundMotion:event.target.value as InvitationDesign["backgroundMotion"]})}>
          {INVITATION_BACKGROUND_MOTIONS.map(value=><option key={value} value={value}>{backgroundLabels[value]}</option>)}
        </ControlSelect>
        <Dialog open={backgroundOpen} onOpenChange={open=>{if(open)setBackgroundReplay(value=>value+1);setBackgroundOpen(open);}}>
          <DialogTrigger render={<Button type="button" variant="outline" size="sm" disabled={design.backgroundMotion==="none"} className="shrink-0 whitespace-nowrap"/>}><Play aria-hidden="true" className="size-4"/>Testar efeito</DialogTrigger>
          <DialogContent className="studio-visual-dialog">
            <DialogHeader className="pr-9"><DialogTitle>{backgroundLabels[design.backgroundMotion]}</DialogTitle><DialogDescription>Veja como o efeito aparece no convite. O teste não altera suas configurações.</DialogDescription></DialogHeader>
            <div className="relative isolate grid min-h-64 place-items-center overflow-hidden rounded-xl border border-app-line p-6 text-center" style={{background:design.colors.background,color:design.colors.text}}>
              <div className="relative z-0 w-full max-w-xs space-y-2 rounded-xl p-6" style={sampleStyle}>
                <p className="text-xs uppercase tracking-widest">Você está convidado</p>
                <p className="text-2xl font-semibold">Uma celebração especial</p>
                <p className="text-sm">Venha festejar com a gente!</p>
              </div>
              {backgroundOpen && <InvitationAmbientBackground key={backgroundReplay} mode={design.backgroundMotion}/>}
            </div>
            <p className="hidden text-xs text-app-ink-muted motion-reduce:block">Seu dispositivo está configurado para reduzir movimentos; a animação foi desativada.</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={()=>setBackgroundReplay(value=>value+1)}><RotateCcw aria-hidden="true"/>Testar novamente</Button>
              <Button type="button" onClick={()=>setBackgroundOpen(false)}>Fechar</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <p className="text-xs text-app-ink-muted">Animação decorativa de curta duração, independente da abertura e do efeito de confirmação.</p>
    </div>
  </div>;
}
