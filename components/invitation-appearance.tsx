"use client";
import { RichTextRenderer } from "@/components/ui/rich-text/rich-text-renderer";
import { ChristmasGarland, ChristmasTree } from "@/components/christmas-invitation-art";
import { BotecoArt, BotecoStrokes, HalloweenArt } from "@/components/invitation-theme-art";
import { themedInvitationFonts } from "@/lib/themed-invitation-fonts";
import { invitationFontVariables } from "@/lib/invitation-fonts";

import { useEffect, useState } from "react";
import { CalendarDays, CalendarPlus, Clock3, Gift, MapPin } from "lucide-react";
import { formatEventDate } from "@/lib/date-format";
import { DEFAULT_TIME_ZONE, parseEventDateTime } from "@/lib/timezone";
import { DialogTrigger } from "@/components/ui/dialog";
import {
  getInvitationTemplate,
  invitationReadableInk,
  pintadinhaPortrait,
  INVITATION_FONT_OPTIONS,
  type InvitationDesign,
} from "@/lib/invitation-design";

export type InvitationAppearanceEvent = Pick<
  import("@/lib/event-management-types").EventCore,
  "eventName" | "dateOfEvent" | "timeOfEvent" | "addressOfEvent" | "city" | "state"
> & {
  image?: string;
  locationUrl?: string;
};

type InvitationFamily =
  | "editorial"
  | "botanical"
  | "celebration"
  | "black-gold"
  | "baby"
  | "reveal";

function familyForLayout(layout: ReturnType<typeof getInvitationTemplate>["layout"]): InvitationFamily {
  if (["bilhete", "diploma"].includes(layout)) return "black-gold";
  if (["festa", "varal", "disco", "polaroid", "cartaz"].includes(layout)) return "celebration";
  if (["lua", "nuvem", "janela", "livro"].includes(layout)) return "baby";
  if (["dueto", "envelope", "palpite"].includes(layout)) return "reveal";
  if (["curva", "arco", "moldura", "mesa"].includes(layout)) return "botanical";
  return "editorial";
}

function eventDateParts(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return {
      eyebrow: "DATA DO EVENTO",
      date: formatEventDate(value),
    };
  }

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const weekday = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    timeZone: "UTC",
  }).format(date);
  const monthName = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    timeZone: "UTC",
  }).format(date);

  return {
    eyebrow: `${weekday} • ${monthName}`,
    date: `${day} . ${month} . ${year}`,
  };
}

function calendarLinks(event: InvitationAppearanceEvent) {
  if (!/^\d{2}:\d{2}$/.test(event.timeOfEvent)) return null;
  const start = parseEventDateTime(event.dateOfEvent, event.timeOfEvent);
  if (!start) return null;
  const stamp = start.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const end = new Date(start.getTime() + 60 * 60 * 1000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const location = [event.addressOfEvent, event.city, event.state].filter(Boolean).join(", ");
  const google = new URLSearchParams({ action: "TEMPLATE", text: event.eventName, dates: stamp + "/" + end, location, ctz: DEFAULT_TIME_ZONE });
  const apple = new URLSearchParams({ title: event.eventName, date: event.dateOfEvent, time: event.timeOfEvent, location });
  return { google: "https://calendar.google.com/calendar/render?" + google, apple: "/api/calendar/event?" + apple };
}

function countdownTarget(date: string, time: string) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const target = parseEventDateTime(date, time)?.getTime();
  return target != null && Number.isFinite(target) ? target : null;
}

function Countdown({ date, time, previewMode, label = "Falta pouco para celebrarmos" }: { date: string; time: string; previewMode: boolean; label?: string }) {
  const target = countdownTarget(date, time);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);
  if (target === null) return previewMode ? <p role="status" className="invite-countdown-label rounded-lg border border-current px-3 py-2">A data ou o horário informado é inválido. Confira os dados do evento.</p> : null;
  const seconds = now === null ? null : Math.max(0, Math.ceil((target - now) / 1000));
  if (seconds === 0) return previewMode ? <p role="status" className="invite-countdown-label rounded-lg border border-current px-3 py-2">A data e o horário informados já expiraram. Escolha uma data e um horário futuros.</p> : <p className="invite-countdown-label">Chegou o dia do evento!</p>;
  const units = [ ["Dias", seconds === null ? null : Math.floor(seconds / 86400)], ["Horas", seconds === null ? null : Math.floor(seconds / 3600) % 24], ["Min", seconds === null ? null : Math.floor(seconds / 60) % 60], ["Seg", seconds === null ? null : seconds % 60] ] as const;
  return <><p className="invite-countdown-label">{label}</p><div className="invite-countdown" aria-label="Tempo restante para o evento">{units.map(([label, value]) => <span key={label}><strong>{value === null ? "–" : String(value).padStart(2,"0")}</strong><small>{label}</small></span>)}</div></>;
}

export function InvitationDateDisplay({ mode, date, time, previewMode = false, compact = false, countdownLabel, illustrated = false }: { mode: InvitationDesign["dateDisplay"]; date: string; time: string; previewMode?: boolean; compact?: boolean; countdownLabel?: string; illustrated?: boolean }) {
  const parts = eventDateParts(date);
  const valid = countdownTarget(date, time) !== null;
  const showDate = mode !== "countdown" || (!previewMode && !valid);
  return <div className="invitation-appearance__schedule" data-date-display={mode} data-compact={compact}>
    {showDate && (illustrated ? <div className="cp-pintadinha-date-line">
      <div className="cp-pintadinha-detail"><CalendarDays aria-hidden="true"/><div><p className="invitation-appearance__eyebrow">{parts.eyebrow}</p><p className="invitation-appearance__date">{parts.date}</p></div></div>
      <div className="cp-pintadinha-detail"><Clock3 aria-hidden="true"/><div><p className="invitation-appearance__eyebrow">Horário</p><p className="invitation-appearance__time">{time}</p></div></div>
    </div> : <><p className="invitation-appearance__eyebrow">{parts.eyebrow}</p><p className="invitation-appearance__date">{parts.date}</p><p className="invitation-appearance__time">Às {time}</p></>)}
    {mode !== "date" && <Countdown date={date} time={time} previewMode={previewMode} label={countdownLabel} />}
  </div>;
}

function InvitationTitle({ title }: { title: string }) {
  const pair = title.split(/\s+&\s+/);
  if (pair.length !== 2 || !pair[0] || !pair[1]) return <>{title}</>;
  return (
    <>
      <span>{pair[0]}</span>
      <span className="invitation-appearance__title-separator">&amp;</span>
      <span>{pair[1]}</span>
    </>
  );
}

export function InvitationAppearance({
  design,
  event,
  compact = false,
  previewMode = false,
  showMapLink = true,
  showGiftAction = false,
}: {
  design: InvitationDesign;
  event: InvitationAppearanceEvent;
  compact?: boolean;
  previewMode?: boolean;
  showMapLink?: boolean;
  showGiftAction?: boolean;
}) {
  const template = getInvitationTemplate(design.template);
  const family = familyForLayout(template.layout);
  const fixedThemeArt = template.theme === "Galinha Pintadinha";
  const portrait = pintadinhaPortrait(template, event.image);
  const image = fixedThemeArt ? template.photo : event.image || template.photo;
  const [dimensions, setDimensions] = useState<{ source: string; ratio: number } | null>(null);
  useEffect(() => {
    let active = true;
    const picture = new window.Image();
    picture.onload = () => { if (active && picture.naturalHeight) setDimensions({ source: image, ratio: picture.naturalWidth / picture.naturalHeight }); };
    picture.src = image;
    return () => { active = false; picture.onload = null; };
  }, [image]);
  const ratio = dimensions?.source === image ? dimensions.ratio : null;
  const orientation = ratio == null ? "unknown" : ratio < 0.92 ? "vertical" : ratio > 1.08 ? "horizontal" : "square";
  const calendar = calendarLinks(event);
  const [appleDevice, setAppleDevice] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setAppleDevice(/iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent)), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const ornament = design.ornament === "flowers"
    ? "/invite-assets/flores.webp"
    : design.ornament === "leaves"
      ? "/invite-assets/eucalipto.webp"
      : null;

  if (template.collectionEdition) {
    const edition = template.collectionEdition;
    const pintadinha = edition === "pintadinha-quintal" || edition === "pintadinha-bolo";
    const customCover = !pintadinha && Boolean(event.image && event.image !== template.photo);
    const framed = edition === "arch" || edition === "botanical";
    const heading = <header className="cp-collection-heading">
      {!pintadinha && <p className="invitation-appearance__eyebrow">{design.subtitle || "VOCÊ ESTÁ CONVIDADO"}</p>}
      <h2 className="invitation-appearance__title"><InvitationTitle title={event.eventName} /></h2>
      {pintadinha && design.subtitle && <p className="cp-pintadinha-ribbon">{design.subtitle}</p>}
    </header>;
    const cover = <div className="invitation-appearance__art cp-collection-cover">
      <div role="img" aria-label={pintadinha ? "Personagens e cenário da Galinha Pintadinha" : `Imagem do evento ${event.eventName}`} className="invitation-appearance__image" style={{backgroundImage: `url(${JSON.stringify(image)})`, backgroundPosition: pintadinha ? "50% 50%" : `${design.photoPositionX}% ${design.photoPositionY}%`}} />
    </div>;
    const portraitFrame = portrait && pintadinha ? <div className="cp-pintadinha-portrait-zone">
      <div className="cp-pintadinha-portrait-frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="cp-pintadinha-portrait" src={portrait} alt={`Foto de ${event.eventName}`} style={{objectPosition: `${design.photoPositionX}% ${design.photoPositionY}%`}} />
        <span className="cp-pintadinha-portrait-decoration" aria-hidden="true">{edition === "pintadinha-quintal" ? "✿" : "🎀"}</span>
      </div>
    </div> : null;
    const message = design.blocks.includes("message") && (design.messageRich || design.message || design.descriptionRich) ? <div className="cp-collection-message">
      {design.messageRich ? <RichTextRenderer value={design.messageRich} fallback={design.message} className="invitation-appearance__rich-message"/> : design.message && <p className="invitation-appearance__message">{design.message}</p>}
      {design.descriptionRich && <RichTextRenderer value={design.descriptionRich} className="invitation-appearance__rich-message"/>}
    </div> : null;
    const details = (design.blocks.includes("schedule") || design.blocks.includes("venue")) && <div className="cp-collection-details">
      {design.blocks.includes("schedule") && <InvitationDateDisplay mode={design.dateDisplay} date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode} compact={compact} illustrated={pintadinha}/>}
      {design.blocks.includes("venue") && (pintadinha ? <div className="invitation-appearance__venue cp-pintadinha-detail cp-pintadinha-location"><MapPin aria-hidden="true"/><div><p className="invitation-appearance__eyebrow">Local da festa</p><p className="invitation-appearance__venue-name">{event.addressOfEvent}</p><p>{[event.city,event.state].filter(Boolean).join(", ")}</p>{!compact && showMapLink && event.locationUrl && <a className="cp-pintadinha-map" href={event.locationUrl} target="_blank" rel="noopener noreferrer">Como chegar</a>}</div></div> : <div className="invitation-appearance__venue"><p className="invitation-appearance__venue-name">{event.addressOfEvent}</p><p>{event.city}, {event.state}</p></div>)}
    </div>;
    const extras = !compact && <>
      {design.attentionMessage && <p className="invitation-appearance__attention">{design.attentionMessage}</p>}
      <nav aria-label="Ações do convite" className="invitation-appearance__actions">
        {!pintadinha && showMapLink && event.locationUrl && <a href={event.locationUrl} rel="noopener noreferrer" target="_blank"><MapPin aria-hidden="true"/><span>Localização</span></a>}
        {design.giftsEnabled && showGiftAction && <DialogTrigger type="button" className="invitation-gift-action"><Gift aria-hidden="true"/><span>{pintadinha ? "Lista de presentes" : "Presentes"}</span></DialogTrigger>}
        {!pintadinha && calendar && <a href={appleDevice ? calendar.apple : calendar.google} target={appleDevice ? undefined : "_blank"} rel={appleDevice ? undefined : "noopener noreferrer"}><CalendarPlus aria-hidden="true"/><span>Salvar no calendário</span></a>}
      </nav>
    </>;
    const body = <div className="cp-collection-body">{message}{details}{extras}</div>;
    return <article
      data-photo-orientation={orientation}
      data-invitation-layout={template.layout}
      data-invitation-template={template.id}
      data-invitation-edition={edition}
      data-custom-cover={customCover ? "true" : undefined}
      className={["invitation-appearance","cp-collection",compact ? "invitation-appearance--compact" : "",invitationFontVariables].join(" ")}
      style={{
        "--invitation-background": design.colors.background,
        "--invitation-card": design.colors.card,
        "--invitation-text": design.colors.text,
        "--invitation-accent": design.colors.button,
        "--cp-action-ink": invitationReadableInk(design.colors.button),
        "--invite-title-font": INVITATION_FONT_OPTIONS[design.titleFont === "model" ? (template.modelTitleFont ?? "cormorant") : design.titleFont].family,
        "--invite-body-font": INVITATION_FONT_OPTIONS[design.bodyFont === "model" ? (template.modelBodyFont ?? "outfit") : design.bodyFont].family,
        "--collection-image-width": `${design.photoWidth}%`,
        "--collection-art": `url(${JSON.stringify(template.photo)})`,
      } as React.CSSProperties}>
      {edition === "cinema" ? <>{cover}<div className="invitation-appearance__paper cp-collection-paper">{heading}{body}</div></>
        : pintadinha ? <>
            <div className="cp-pintadinha-hero">
              <div className="cp-pintadinha-brand" aria-label="Galinha Pintadinha"><span>Galinha</span><strong>Pintadinha</strong></div>
              {cover}
            </div>
            <div className="invitation-appearance__paper cp-collection-paper cp-pintadinha-paper">
              {portraitFrame}
              {heading}{message}{details}{extras}
            </div>
          </>
        : framed ? <div className="invitation-appearance__paper cp-collection-paper">
            <span className="cp-collection-frame" aria-hidden="true"/>
            <span className="cp-collection-emblem" aria-hidden="true">{edition === "arch" ? "✦" : "♡"}</span>
            {heading}{customCover && cover}{body}
          </div>
        : edition === "editorial" ? <div className="invitation-appearance__paper cp-collection-paper">
            <div className="cp-editorial-masthead" aria-hidden="true"><span>CELEBRAÇÃO</span><span>EDIÇÃO ESPECIAL</span></div>
            {heading}<div className="cp-editorial-feature">{message}{cover}</div>{details}{extras}
          </div>
        : edition === "collage" ? <div className="invitation-appearance__paper cp-collection-paper">
            <div className="cp-collage-top">{cover}{heading}</div>
            <div className="cp-collage-bottom">{details}<span className="cp-collage-decoration" aria-hidden="true"/></div>
            {message}{extras}
          </div>
        : edition === "storybook" || edition === "worlds" ? <div className="invitation-appearance__paper cp-collection-paper">
            {heading}{cover}{body}<span className="cp-book-ribbon" aria-hidden="true"/>
          </div>
        : edition === "duet" ? <div className="invitation-appearance__paper cp-collection-paper">
            {heading}{cover}{body}
          </div>
        : edition === "letter" ? <div className="invitation-appearance__paper cp-collection-paper">
            <span className="cp-letter-seal" aria-hidden="true">♡</span>{heading}{body}{cover}
          </div>
        : <>{cover}<div className="invitation-appearance__paper cp-collection-paper">{heading}{body}</div></>}
      {ornament && <span className="cp-collection-ornament" aria-hidden="true" style={{backgroundImage:`url(${JSON.stringify(ornament)})`}}/>}
    </article>;
  }

  if (template.layout === "christmas") {
    const parts = eventDateParts(event.dateOfEvent);
    const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(event.dateOfEvent);
    const date = dateMatch ? new Date(Date.UTC(Number(dateMatch[1]), Number(dateMatch[2])-1, Number(dateMatch[3]))) : null;
    const month = date ? new Intl.DateTimeFormat("pt-BR",{month:"short",timeZone:"UTC"}).format(date).replace(".","") : "";
    const weekday = date ? new Intl.DateTimeFormat("pt-BR",{weekday:"long",timeZone:"UTC"}).format(date) : "";
    return <article
      data-photo-orientation={orientation} data-invitation-layout="christmas" data-invitation-family={family}
      className={["invitation-appearance","cp-xmas-invitation","cp-xmas-art-colors",compact?"invitation-appearance--compact":"",invitationFontVariables].join(" ")}
      style={{
        "--invitation-background":design.colors.background,
        "--invitation-card":design.colors.card,
        "--invitation-text":design.colors.text,
        "--invitation-accent":design.colors.button,
        "--cp-xmas-on-accent":invitationReadableInk(design.colors.button),
        ...(design.titleFont!=="model"?{"--invite-title-font":INVITATION_FONT_OPTIONS[design.titleFont]?.family}:{}),
        ...(design.bodyFont!=="model"?{"--invite-body-font":INVITATION_FONT_OPTIONS[design.bodyFont]?.family}:{}),
      } as React.CSSProperties}>
      <ChristmasGarland/>
      <header className="cp-xmas-hero">
        <p className="cp-xmas-kicker">{design.subtitle||"Com carinho, você está convidado"}</p>
        <h2 className="invitation-appearance__title">{event.eventName}</h2>
        <span className="cp-xmas-divider" aria-hidden="true">❧ ✦ ❧</span>
      </header>
      {image!==template.photo&&<div className="invitation-appearance__art cp-xmas-photo" style={{width:design.photoWidth+"%"}}>
        <div role="img" aria-label={"Imagem do evento "+event.eventName} className="invitation-appearance__image" style={{backgroundImage:"url("+JSON.stringify(image)+")",backgroundPosition:design.photoPositionX+"% "+design.photoPositionY+"%"}}/>
        {ornament&&!compact&&<><span aria-hidden="true" className="invitation-appearance__ornament invitation-appearance__ornament--left" style={{backgroundImage:"url("+JSON.stringify(ornament)+")"}}/><span aria-hidden="true" className="invitation-appearance__ornament invitation-appearance__ornament--right" style={{backgroundImage:"url("+JSON.stringify(ornament)+")"}}/></>}
      </div>}
      <div className="invitation-appearance__paper cp-xmas-paper">
        {design.blocks.map(block=>{
          if(block==="message")return <div key={block} className="cp-xmas-message">
            {(design.messageRich||design.message)&&(design.messageRich?<RichTextRenderer value={design.messageRich} fallback={design.message} className="invitation-appearance__rich-message"/>:<p className="invitation-appearance__message">{design.message}</p>)}
            {design.descriptionRich&&<RichTextRenderer value={design.descriptionRich} className="invitation-appearance__rich-message"/>}
          </div>;
          if(block==="schedule")return <section key={block} className="cp-xmas-schedule">
            {(design.dateDisplay!=="countdown")&&(dateMatch&&date&&!Number.isNaN(date.getTime())?<div className="cp-xmas-date-row"><div className="cp-xmas-date-side">{weekday}</div><div className="cp-xmas-date-center"><span>{month}</span><strong>{dateMatch[3]}</strong><span>{dateMatch[1]}</span></div><div className="cp-xmas-date-side">{event.timeOfEvent}<small>HORAS</small></div></div>:<p>{parts.date} · {event.timeOfEvent}</p>)}
            {design.dateDisplay!=="date"&&<Countdown date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode}/>}
          </section>;
          return <section key={block} className="cp-xmas-venue"><p className="cp-xmas-kicker">Local</p><p className="invitation-appearance__venue-name">{event.addressOfEvent}</p><p>{[event.city,event.state].filter(Boolean).join(" · ")}</p></section>;
        })}
        {!compact&&design.attentionMessage&&<p className="invitation-appearance__attention">{design.attentionMessage}</p>}
        {!compact&&<nav aria-label="Ações do convite" className="invitation-appearance__actions cp-xmas-actions">
          {showMapLink&&event.locationUrl&&<a href={event.locationUrl} rel="noopener noreferrer" target="_blank"><MapPin aria-hidden="true"/><span>Como chegar</span></a>}
          {calendar&&<a href={appleDevice?calendar.apple:calendar.google} target={appleDevice?undefined:"_blank"} rel={appleDevice?undefined:"noopener noreferrer"}><CalendarPlus aria-hidden="true"/><span>Salvar na agenda</span></a>}
          {design.giftsEnabled&&showGiftAction&&<DialogTrigger type="button" className="invitation-gift-action"><Gift aria-hidden="true"/><span>Lista de presentes</span></DialogTrigger>}
        </nav>}
        {!compact&&<p className="cp-xmas-wishes">Feliz Natal! Te espero lá.</p>}
      </div>
      <div className="cp-xmas-art-footer"><ChristmasTree lit compact/></div>
    </article>;
  }

  if (template.layout === "boteco" || template.layout === "halloween") {
    const boteco = template.layout === "boteco";
    const showSchedule = design.blocks.includes("schedule");
    const showVenue = design.blocks.includes("venue");
    const parts = eventDateParts(event.dateOfEvent);
    return <article
      data-photo-orientation={orientation}
      data-invitation-layout={template.layout}
      data-invitation-family={family}
      className={["invitation-appearance", "cp-themed-invitation", compact ? "invitation-appearance--compact" : "", invitationFontVariables, themedInvitationFonts].join(" ")}
      style={{
        "--invitation-background": design.colors.background,
        "--invitation-card": design.colors.card,
        "--invitation-text": design.colors.text,
        "--invitation-accent": design.colors.button,
        "--cp-theme-on-accent": invitationReadableInk(design.colors.button),
        ...(design.titleFont !== "model" ? { "--invite-title-font": INVITATION_FONT_OPTIONS[design.titleFont]?.family } : {}),
        ...(design.bodyFont !== "model" ? { "--invite-body-font": INVITATION_FONT_OPTIONS[design.bodyFont]?.family } : {}),
      } as React.CSSProperties}
    >
      <header className="cp-theme-hero">
        {boteco ? <BotecoStrokes/> : <span className="cp-halloween-stars" aria-hidden="true">✦ · ☾ · ✦</span>}
        <p className="cp-theme-kicker">{design.subtitle || "Você está convidado"}</p>
        <p className="cp-theme-headline">{boteco ? "Bora comemorar?" : "Uma noite de mistérios"}</p>
        <h2 className="invitation-appearance__title">{event.eventName}</h2>
        {boteco ? <svg aria-hidden="true" className="cp-boteco-underline" viewBox="0 0 230 34"><path d="M11 4Q-2 28 37 24L198 16Q225 7 216 29M96 5L85 31M113 5L103 31" stroke="#e9b519" strokeWidth="7" fill="none" strokeLinecap="round"/></svg> : null}
      </header>
      <div className="invitation-appearance__art cp-theme-photo" style={{width:design.photoWidth+"%"}}>
        <div aria-label={"Imagem do evento "+event.eventName} className="invitation-appearance__image" role="img" style={{backgroundImage:"url("+JSON.stringify(image)+")",backgroundPosition:design.photoPositionX+"% "+design.photoPositionY+"%"}}/>
        {ornament && !compact && <><span aria-hidden="true" className="invitation-appearance__ornament invitation-appearance__ornament--left" style={{backgroundImage:"url("+JSON.stringify(ornament)+")"}}/><span aria-hidden="true" className="invitation-appearance__ornament invitation-appearance__ornament--right" style={{backgroundImage:"url("+JSON.stringify(ornament)+")"}}/></>}
      </div>
      {boteco ? <BotecoArt/> : <HalloweenArt/>}
      <div className="invitation-appearance__paper cp-theme-paper">
        {design.blocks.includes("message") && (design.messageRich || design.message) && (design.messageRich ? <RichTextRenderer value={design.messageRich} fallback={design.message} className="invitation-appearance__rich-message"/> : <p className="invitation-appearance__message">{design.message}</p>)}
        {design.blocks.includes("message") && design.descriptionRich && <RichTextRenderer value={design.descriptionRich} className="invitation-appearance__rich-message"/>}
        {showSchedule && design.dateDisplay !== "date" && <section className="cp-theme-countdown"><InvitationDateDisplay mode="countdown" date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode} countdownLabel={boteco ? "Falta pouco pro brinde!" : undefined}/></section>}
        {(showSchedule || showVenue || !compact) && <div className="cp-theme-receipt">
          <p className="cp-theme-receipt__caption">{boteco ? "Anota aí, garçom!" : "A noite está marcada"}</p>
          <div className="cp-theme-receipt__heading"><strong>{boteco ? "COMANDA" : "O ENCONTRO"}</strong><span>{boteco ? "Mesa da festa" : "Prepare sua fantasia"}</span></div>
          {showSchedule && design.dateDisplay !== "countdown" && <>
            <div className="cp-theme-receipt__row"><span>Data</span><i aria-hidden="true"/><strong>{parts.date}</strong></div>
            <div className="cp-theme-receipt__row"><span>Horário</span><i aria-hidden="true"/><strong>{event.timeOfEvent}</strong></div>
          </>}
          {showVenue && <>
            <div className="cp-theme-receipt__row"><span>Local</span><i aria-hidden="true"/><strong>{event.addressOfEvent}</strong></div>
            <div className="cp-theme-receipt__row"><span>Cidade</span><i aria-hidden="true"/><strong>{[event.city,event.state].filter(Boolean).join(" · ")}</strong></div>
          </>}
          {!compact && design.attentionMessage && <p className="invitation-appearance__attention">{design.attentionMessage}</p>}
          {!compact && <nav aria-label="Ações do convite" className="invitation-appearance__actions cp-theme-actions">
            {showMapLink && event.locationUrl && <a href={event.locationUrl} rel="noopener noreferrer" target="_blank"><MapPin aria-hidden="true"/><span>Ver no mapa</span></a>}
            {calendar && <a href={appleDevice ? calendar.apple : calendar.google} target={appleDevice ? undefined : "_blank"} rel={appleDevice ? undefined : "noopener noreferrer"}><CalendarPlus aria-hidden="true"/><span>Salvar na agenda</span></a>}
            {design.giftsEnabled && showGiftAction && <DialogTrigger type="button" className="invitation-gift-action"><Gift aria-hidden="true"/><span>Lista de presentes</span></DialogTrigger>}
          </nav>}
          {!compact && <p className="cp-theme-total">{boteco ? "Sua presença não tem preço!" : "Te espero… se tiver coragem!"}</p>}
        </div>}
        {boteco ? <BotecoStrokes/> : <span className="cp-halloween-stars" aria-hidden="true">✦ · ☾ · ✦</span>}
      </div>
    </article>;
  }

  return (
    <article
      data-photo-orientation={orientation}
      data-invitation-family={family}
      data-invitation-layout={template.layout}
      data-invitation-template={template.id}
      className={`invitation-appearance ${compact ? "invitation-appearance--compact" : ""} ${invitationFontVariables}`}
      style={{
        "--invitation-background": design.colors.background,
        "--invitation-card": design.colors.card,
        "--invitation-text": design.colors.text,
        "--invitation-accent": design.colors.button,
        ...(design.titleFont !== "model" ? { "--invite-title-font": INVITATION_FONT_OPTIONS[design.titleFont]?.family } : template.modelTitleFont ? { "--invite-title-font": INVITATION_FONT_OPTIONS[template.modelTitleFont].family } : {}),
        ...(design.bodyFont !== "model" ? { "--invite-body-font": INVITATION_FONT_OPTIONS[design.bodyFont]?.family } : template.modelBodyFont ? { "--invite-body-font": INVITATION_FONT_OPTIONS[template.modelBodyFont].family } : {}),
      } as React.CSSProperties}
    >
      <div className="invitation-appearance__art">
        <div
          aria-label={`Imagem do evento ${event.eventName}`}
          className="invitation-appearance__image"
          role="img"
          style={{
            backgroundImage: `linear-gradient(180deg, transparent 55%, rgba(20, 15, 14, 0.2)), url(${JSON.stringify(image)})`,
            backgroundPosition: `${design.photoPositionX}% ${design.photoPositionY}%`,
          }}
        />
        {ornament && !compact && (
          <>
            <span
              aria-hidden="true"
              className="invitation-appearance__ornament invitation-appearance__ornament--left"
              style={{ backgroundImage: `url(${JSON.stringify(ornament)})` }}
            />
            <span
              aria-hidden="true"
              className="invitation-appearance__ornament invitation-appearance__ornament--right"
              style={{ backgroundImage: `url(${JSON.stringify(ornament)})` }}
            />
          </>
        )}
      </div>

      <div className="invitation-appearance__paper">
        <p className="invitation-appearance__eyebrow">
          {design.subtitle || (compact ? "CONVITE ESPECIAL" : "VOCÊ ESTÁ CONVIDADO")}
        </p>

        <h2 className="invitation-appearance__title">
          <InvitationTitle title={event.eventName} />
        </h2>

        {design.blocks.includes("message") && (design.messageRich || design.message) && (
          design.messageRich ? <RichTextRenderer value={design.messageRich} fallback={design.message} className="invitation-appearance__rich-message"/> : <p className="invitation-appearance__message">{design.message}</p>
        )}
        {design.blocks.includes("message") && design.descriptionRich && <RichTextRenderer value={design.descriptionRich} className="invitation-appearance__rich-message"/>}

        {!compact && <span aria-hidden="true" className="invitation-appearance__rule" />}

        {design.blocks.includes("schedule") && <InvitationDateDisplay mode={design.dateDisplay} date={event.dateOfEvent} time={event.timeOfEvent} previewMode={previewMode} compact={compact} />}

        {design.blocks.includes("venue") && (
          <div className="invitation-appearance__venue">
            <p className="invitation-appearance__venue-name">{event.addressOfEvent}</p>
            <p>{event.city}, {event.state}</p>
          </div>
        )}

        {!compact && design.attentionMessage && (
          <p className="invitation-appearance__attention">{design.attentionMessage}</p>
        )}

        {!compact && (
          <nav aria-label="Ações do convite" className="invitation-appearance__actions">
            {showMapLink && event.locationUrl && (
              <a href={event.locationUrl} rel="noopener noreferrer" target="_blank">
                <MapPin aria-hidden="true" />
                <span>Localização</span>
              </a>
            )}
            {design.giftsEnabled && showGiftAction && (
              <DialogTrigger type="button" className="invitation-gift-action">
                <Gift aria-hidden="true" />
                <span>Presentes</span>
              </DialogTrigger>
            )}
            {calendar && (
              <a href={appleDevice ? calendar.apple : calendar.google} target={appleDevice ? undefined : "_blank"} rel={appleDevice ? undefined : "noopener noreferrer"}>
                <CalendarPlus aria-hidden="true" />
                <span>Salvar no calendário</span>
              </a>
            )}
          </nav>
        )}
      </div>
    </article>
  );
}
