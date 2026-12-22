"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { InvitationAppearance } from "@/components/invitation-appearance";
import { DEFAULT_INVITATION_DESIGN, INVITATION_PALETTES, designForTemplate } from "@/lib/invitation-design";

const childDesign = { ...designForTemplate(DEFAULT_INVITATION_DESIGN, "galinha-pintadinha-quintal"), colors: INVITATION_PALETTES.rosa, subtitle: "", ageValue: 1, ageUnit: "years" as const, message: "Venha brincar e festejar com a turma!", dateDisplay: "date" as const };
const childEvent = { eventName: "Valentina", dateOfEvent: "2027-08-22", timeOfEvent: "15:00", addressOfEvent: "Espaço de festas", city: "Brasília", state: "DF" };

export function HomeHeroPreview({ weddingPreview }: { weddingPreview: string }) {
  const [slide, setSlide] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = frame.current, content = sheet.current;
    if (!viewport || !content) return;
    const fit = () => {
      if (content.offsetWidth && content.offsetHeight) content.style.setProperty("--home-preview-scale", String(Math.min(viewport.clientWidth / content.offsetWidth, viewport.clientHeight / content.offsetHeight)));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(viewport); observer.observe(content);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const hero = frame.current?.closest<HTMLElement>(".cps-hero");
    if (hero) hero.dataset.heroSlide = String(slide);
    return () => { if (hero) delete hero.dataset.heroSlide; };
  }, [slide]);
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = window.setInterval(() => {
      if (!reduced.matches && !document.hidden) setSlide(value => (value + 1) % 2);
    }, 8000);
    return () => window.clearInterval(timer);
  }, []);
  return <div className="cps-phone cp-hero-photo" role="img" aria-label={slide === 0 ? "Prévia de convite de casamento" : "Prévia do convite infantil Galinha Pintadinha"}>
    <div className="cps-hero-slide" data-active={slide === 0}><Image src={weddingPreview} alt="" fill sizes="(max-width: 800px) 170px, 280px" priority unoptimized/></div>
    <div ref={frame} className="cps-hero-slide cps-hero-invitation" data-active={slide === 1} aria-hidden="true" inert><div ref={sheet} className="cps-hero-sheet"><InvitationAppearance design={childDesign} event={childEvent} catalogThumbnail /></div></div>
  </div>;
}
