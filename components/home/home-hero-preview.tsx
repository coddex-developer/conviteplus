"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ControlButton } from "@/components/ui/controls";
import Image from "next/image";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { DEFAULT_INVITATION_DESIGN, INVITATION_PALETTES, designForTemplate, getInvitationTemplate, type InvitationTemplateId } from "@/lib/invitation-design";

function sample(id: InvitationTemplateId, eventName: string, dateOfEvent: string, addressOfEvent: string, message: string, ageValue?: number) {
  const template = getInvitationTemplate(id);
  const design = designForTemplate(DEFAULT_INVITATION_DESIGN, id);
  return {
    label: template.label, photo: template.photo,
    design: {
      ...design, colors: id === "galinha-pintadinha-quintal" ? INVITATION_PALETTES.rosa : design.colors,
      subtitle: "", ageValue, ageUnit: "years" as const,
      message, dateDisplay: "date" as const,
    },
    event: { eventName, dateOfEvent, timeOfEvent: ageValue ? "15:00" : "20:00", addressOfEvent, city: "Brasília", state: "DF" },
  };
}

const models = [
  { label: "Casamento", photo: "/invite-assets/casal.jpg" },
  sample("galinha-pintadinha-quintal", "Valentina", "2027-08-22", "Espaço de festas", "Venha brincar e festejar com a turma!", 1),
  sample("noite-de-halloween", "Halloween", "2027-10-31", "Mansão da Lua", "Vista sua fantasia e venha se arrepiar!"),
  sample("princesa-real", "Helena", "2027-09-05", "Jardim Real", "O reino inteiro espera por você!", 5),
  sample("boteco-brasileiro", "Boteco do Rafa", "2027-11-13", "Quintal do Rafa", "Petiscos, samba e bons amigos!"),
  sample("fazendinha-musical", "Bento", "2027-10-10", "Sítio Girassol", "Vai ter música e muita brincadeira!", 3),
];

function FittedInvitation({ model }: { model: ReturnType<typeof sample> }) {
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const content = sheet.current, viewport = content?.parentElement;
    if (!viewport || !content) return;
    const fit = () => {
      if (!content.offsetHeight || !content.offsetWidth) return;
      const scale = Math.min(viewport.clientWidth / content.offsetWidth, viewport.clientHeight / content.offsetHeight);
      content.style.setProperty("--home-preview-scale", String(scale));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  return <div ref={sheet} className="cps-hero-sheet">
    <InvitationAppearance design={model.design} event={model.event} catalogThumbnail />
  </div>;
}

function Phone({ slide, weddingPreview, demo = false }: { slide: number; weddingPreview: string; demo?: boolean }) {
  return <div className={demo ? "cps-demo-real-preview" : "cps-phone cp-hero-photo"} role="img" aria-label={`Prévia de convite — ${models[slide].label}`}>
    {models.map((model, index) => {
      if (demo && slide !== index) return null;
      return <div key={model.label} className="cps-hero-slide" data-active={slide === index} aria-hidden="true" inert
        style={{ backgroundColor: "design" in model ? model.design.colors.card : "inherit" }}>
        {"design" in model ? <FittedInvitation model={model}/> :
          <Image src={weddingPreview} alt="" fill sizes="280px" priority={!demo} unoptimized/>}
      </div>;
    })}
  </div>;
}

export function DemoPhone({ previewSrc }: { previewSrc: string }) {
  const [slide, setSlide] = useState(0);
  const move = (delta: number) => setSlide(i => (i + delta + models.length) % models.length);
  return <>
    <Phone slide={slide} weddingPreview={previewSrc} demo/>
    <div className="cps-demo-switch">
      <ControlButton type="button" aria-label="Modelo anterior" onClick={() => move(-1)}><ChevronLeft size={18}/></ControlButton>
      <span aria-live="polite">{models[slide].label}</span>
      <ControlButton type="button" aria-label="Próximo modelo" onClick={() => move(1)}><ChevronRight size={18}/></ControlButton>
    </div>
  </>;
}

export function HomeHeroPreview({ weddingPreview, children }: { weddingPreview: string; children: ReactNode }) {
  const [slide, setSlide] = useState(0);
  const visual = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = true;
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    if (visual.current) observer.observe(visual.current);
    const timer = window.setInterval(() => {
      if (visible && !reduced.matches && !document.hidden) setSlide(value => (value + 1) % models.length);
    }, 5500);
    return () => { observer.disconnect(); window.clearInterval(timer); };
  }, []);
  return <>
    <div className="cps-editorial-cover">
      {models.map((model, index) => <Image key={model.label} data-active={slide === index} src={model.photo} alt="" fill priority={index === 0} sizes="100vw"/>)}
    </div>
    <div className="cp-home-wrap cp-hero-grid">
      {children}
      <div ref={visual} className="cps-hero-visual">
        <div className="cps-editorial-orbit" aria-hidden="true"/>
        <Phone slide={slide} weddingPreview={weddingPreview}/>
        <div className="cps-hero-badge cp-hero-tag"><Check size={19} aria-hidden="true"/><strong>Presença confirmada</strong></div>
        <span className="cps-visual-label">Prévia ilustrativa</span>
      </div>
    </div>
  </>;
}
